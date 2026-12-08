package com.teamup.teamup.model.service

import com.teamup.teamup.model.entity.SportType
import com.teamup.teamup.model.repository.ClubMemberRepository
import com.teamup.teamup.model.repository.ClubRepository
import com.teamup.teamup.model.repository.MatchRecordSheetRepository
import com.teamup.teamup.model.repository.MatchRepository
import com.teamup.teamup.model.repository.MatchTeamMemberRepository
import com.teamup.teamup.view.RatingRecommendationItem
import com.teamup.teamup.view.RatingRecommendationResponse
import com.teamup.teamup.view.RatingRecommendationSource
import com.teamup.teamup.view.RecordSheetAnalysis
import org.springframework.data.domain.PageRequest
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException

@Service
class RatingRecommendationService(
    private val clubs: ClubRepository,
    private val members: ClubMemberRepository,
    private val matches: MatchRepository,
    private val participants: MatchTeamMemberRepository,
    private val sheets: MatchRecordSheetRepository,
    private val extractor: RecordSheetTextExtractor,
    private val claude: ClaudeRatingRecommendationClient,
    transactionManager: PlatformTransactionManager,
) {
    private val readOnly = TransactionTemplate(transactionManager).apply { isReadOnly = true }

    private data class Evidence(
        val sport: SportType,
        val candidates: List<RatingCandidate>,
        val currentRatings: Map<Long, Int>,
        val matches: List<EvidenceMatch>,
        val sources: List<RatingRecommendationSource>,
    )

    /** Recommends ratings from the most recent record sheets. Nothing is saved; the manager applies chosen ratings separately. */
    fun recommend(managerId: Long, clubId: Long, note: String?): RatingRecommendationResponse {
        val trimmedNote = note?.trim()?.takeIf { it.isNotEmpty() }
        if (trimmedNote != null && trimmedNote.length > MAX_NOTE_LENGTH) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Note is too long")
        }
        // Load everything inside a short read-only transaction; the AI call runs outside it.
        val evidence = checkNotNull(readOnly.execute { loadEvidence(managerId, clubId) })
        val result = claude.recommend(evidence.sport, evidence.candidates, evidence.matches, trimmedNote)
        val candidates = evidence.candidates.associateBy { it.memberId }
        val seen = mutableSetOf<Long>()
        val items = result.recommendations.mapNotNull { suggestion ->
            val candidate = candidates[suggestion.memberId] ?: return@mapNotNull null
            if (suggestion.recommendedScore !in 1..10 || !seen.add(candidate.memberId)) {
                return@mapNotNull null
            }
            val reason = suggestion.reason.trim().take(MAX_REASON_LENGTH)
            if (reason.isEmpty()) return@mapNotNull null
            RatingRecommendationItem(
                candidate.memberId, candidate.name, candidate.position,
                evidence.currentRatings.getValue(candidate.memberId), suggestion.recommendedScore * 10,
                reason,
            )
        }.sortedBy { it.name }
        return RatingRecommendationResponse(evidence.sources, result.summary.trim().take(MAX_SUMMARY_LENGTH), items)
    }

    private fun loadEvidence(managerId: Long, clubId: Long): Evidence {
        val club = clubs.findManaged(clubId, managerId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        val recent = matches.findRecentWithRecordSheets(clubId, PageRequest.of(0, MAX_MATCHES))
        if (recent.isEmpty()) throw ResponseStatusException(HttpStatus.CONFLICT, "No match has a record sheet")
        val active = members.findAllByClubIdAndRemovedFalseAndActiveOrderByIdDesc(clubId, true)
        if (active.isEmpty()) throw ResponseStatusException(HttpStatus.CONFLICT, "No active members")

        val sources = mutableListOf<RatingRecommendationSource>()
        val evidenceMatches = recent.mapIndexed { index, match ->
            val matchId = checkNotNull(match.id)
            val sheet = sheets.findById(matchId).orElseThrow()
            val prepared: EvidenceSheet = if (sheet.mediaType.startsWith("image/")) {
                EvidenceSheet.Image(sheet.fileName, sheet.mediaType, sheet.contents)
            } else {
                runCatching { extractor.extract(sheet.contents) }
                    .map { EvidenceSheet.Text(sheet.fileName, it.text, it.truncated) }
                    .getOrElse { EvidenceSheet.Unreadable(sheet.fileName) }
            }
            sources += RatingRecommendationSource(matchId, match.playedAt, sheet.fileName, when (prepared) {
                is EvidenceSheet.Unreadable -> RecordSheetAnalysis.UNREADABLE
                is EvidenceSheet.Text -> if (prepared.truncated) RecordSheetAnalysis.PARTIAL else RecordSheetAnalysis.FULL
                is EvidenceSheet.Image -> RecordSheetAnalysis.FULL
            })
            val teams = participants.findAllByMatchIdOrderByTeamTeamNumberAscIdAsc(matchId)
                .groupBy { it.team.teamNumber }
                .map { (number, players) -> EvidenceTeam(number, players.map {
                    EvidencePlayer(checkNotNull(it.member.id), it.nameSnapshot, it.positionSnapshot, it.ratingSnapshot / 10.0)
                }) }
            EvidenceMatch(index + 1, match.playedAt, match.memo, teams, prepared)
        }
        return Evidence(
            club.sportType,
            active.map { RatingCandidate(checkNotNull(it.id), it.name, it.position, it.rating / 10.0) },
            active.associate { checkNotNull(it.id) to it.rating },
            evidenceMatches,
            sources,
        )
    }

    companion object {
        const val MAX_MATCHES = 3
        const val MAX_NOTE_LENGTH = 2000
        private const val MAX_REASON_LENGTH = 300
        private const val MAX_SUMMARY_LENGTH = 500
    }
}
