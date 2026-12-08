package com.teamup.teamup.model.service

import com.teamup.teamup.model.entity.*
import com.teamup.teamup.model.repository.*
import com.teamup.teamup.view.RecordSheetAnalysis
import org.apache.poi.xssf.usermodel.XSSFWorkbook
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.http.HttpStatus
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.json.JsonMapper
import java.io.ByteArrayOutputStream
import java.time.Instant
import java.util.UUID
import kotlin.test.*

/** Records each request and returns a canned answer instead of calling Claude. */
class FakeRatingClient : ClaudeRatingRecommendationClient(JsonMapper(), "", "test-model") {
    var answer = AiRatingResult("요약", emptyList())
    val calls = mutableListOf<Triple<List<RatingCandidate>, List<EvidenceMatch>, String?>>()
    override fun recommend(sport: SportType, candidates: List<RatingCandidate>, matches: List<EvidenceMatch>, note: String?): AiRatingResult {
        calls += Triple(candidates, matches, note)
        return answer
    }
}

@DataJpaTest(properties = [
    "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
    "spring.sql.init.mode=always", "spring.sql.init.schema-locations=classpath:social-login-schema.sql",
])
@Import(
    RatingRecommendationService::class, RecordSheetTextExtractor::class, MatchService::class, ClubMemberService::class,
    TeamAssignmentService::class, TeamBalancer::class, ClubService::class, NaturalConditionService::class,
    RatingRecommendationServiceTest.FakeClientConfig::class,
)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class RatingRecommendationServiceTest {
    @TestConfiguration
    class FakeClientConfig { @Bean fun ratingClient() = FakeRatingClient() }

    @Autowired lateinit var service: RatingRecommendationService
    @Autowired lateinit var claude: FakeRatingClient
    @org.springframework.test.context.bean.override.mockito.MockitoBean lateinit var embeddings: EmbeddingConstraintClient
    @Autowired lateinit var matchService: MatchService
    @Autowired lateinit var memberService: ClubMemberService
    @Autowired lateinit var users: UserRepository
    @Autowired lateinit var clubs: ClubRepository
    @Autowired lateinit var members: ClubMemberRepository
    @Autowired lateinit var memberships: ClubMembershipRepository
    @Autowired lateinit var matches: MatchRepository
    @Autowired lateinit var teams: MatchTeamRepository
    @Autowired lateinit var participants: MatchTeamMemberRepository
    @Autowired lateinit var sheets: MatchRecordSheetRepository
    private var ownerId = 0L
    private var clubId = 0L
    private lateinit var ids: List<Long>

    @BeforeEach
    fun setup() {
        sheets.deleteAllInBatch(); participants.deleteAllInBatch(); teams.deleteAllInBatch(); matches.deleteAllInBatch()
        memberships.deleteAllInBatch(); members.deleteAllInBatch(); clubs.deleteAllInBatch(); users.deleteAllInBatch()
        claude.calls.clear(); claude.answer = AiRatingResult("요약", emptyList())
        ownerId = users.save(User("Owner")).id!!
        clubId = clubs.save(Club(users.getReferenceById(ownerId), "Club", SportType.BASKETBALL)).id!!
        ids = (1..4).map { memberService.create(ownerId, clubId, "선수$it", "PG", it * 20, null, null).id }
    }

    private fun match(day: Int, sheetName: String? = null, contents: ByteArray = xlsx("기록 $day")): Long {
        val id = matchService.confirm(ownerId, clubId, UUID.randomUUID(), ids, listOf(ids.take(2), ids.drop(2)),
            Instant.parse("2026-11-%02dT01:00:00Z".format(day)), "경기 $day").id
        if (sheetName != null) matchService.saveRecordSheet(ownerId, clubId, id, sheetName, contents)
        return id
    }

    private fun xlsx(text: String): ByteArray = XSSFWorkbook().use { workbook ->
        workbook.createSheet("기록").createRow(0).createCell(0).setCellValue(text)
        ByteArrayOutputStream().also(workbook::write).toByteArray()
    }

    @Test
    fun `only managers can request recommendations and a record sheet is required`() {
        val member = users.save(User("Member"))
        memberships.save(ClubMembership(clubs.findById(clubId).orElseThrow(), member))
        match(1, "기록.xlsx")
        val forbidden = assertFailsWith<ResponseStatusException> { service.recommend(member.id!!, clubId, null) }
        assertEquals(HttpStatus.NOT_FOUND, forbidden.statusCode)

        sheets.deleteAllInBatch()
        val missing = assertFailsWith<ResponseStatusException> { service.recommend(ownerId, clubId, null) }
        assertEquals(HttpStatus.CONFLICT, missing.statusCode)
        assertTrue(claude.calls.isEmpty())
    }

    @Test
    fun `uses the three most recent record sheets and passes the trimmed note`() {
        match(1, "가장 오래된.xlsx")
        val photo = byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10, 0)
        val second = match(2, "사진.png", photo)
        val third = match(3, "세번째.xlsx")
        match(4)
        val newest = match(5, "최신.xlsx")

        val result = service.recommend(ownerId, clubId, "  민수는 수비가 좋아짐  ")

        val (candidates, evidence, note) = claude.calls.single()
        assertEquals("민수는 수비가 좋아짐", note)
        assertEquals(listOf(newest, third, second), result.sources.map { it.matchId })
        assertEquals(listOf("최신.xlsx", "세번째.xlsx", "사진.png"), evidence.map { it.sheet.fileName })
        assertEquals("## 시트: 기록\n기록 5", (evidence[0].sheet as EvidenceSheet.Text).text)
        assertContentEquals(photo, (evidence[2].sheet as EvidenceSheet.Image).bytes)
        assertEquals(ids.toSet(), candidates.map { it.memberId }.toSet())
        assertEquals(listOf(2, 2), evidence[0].teams.map { it.players.size })
        assertTrue(result.sources.all { it.analysis == RecordSheetAnalysis.FULL })
    }

    @Test
    fun `discards AI suggestions for unknown or removed players, bad scores, duplicates and empty reasons`() {
        match(1, "기록.xlsx")
        memberService.remove(ownerId, clubId, ids[3])
        claude.answer = AiRatingResult("두 경기 기록을 분석했습니다.", listOf(
            AiRatingSuggestion(ids[0], 7, "득점 12점"),
            AiRatingSuggestion(ids[0], 2, "중복"),
            AiRatingSuggestion(ids[1], 11, "범위 밖"),
            AiRatingSuggestion(ids[2], 5, "  "),
            AiRatingSuggestion(ids[3], 6, "삭제한 선수"),
            AiRatingSuggestion(999, 6, "없는 선수"),
        ))

        val result = service.recommend(ownerId, clubId, null)

        val item = result.recommendations.single()
        assertEquals(ids[0], item.memberId)
        assertEquals(20, item.currentRating)
        assertEquals(70, item.recommendedRating)
        assertEquals("득점 12점", item.reason)
        assertFalse(claude.calls.single().first.any { it.memberId == ids[3] })
    }

    @Test
    fun `unreadable spreadsheets are reported instead of failing`() {
        match(1, "깨진.xlsx", byteArrayOf(80, 75, 3, 4, 0))
        val result = service.recommend(ownerId, clubId, null)
        assertEquals(RecordSheetAnalysis.UNREADABLE, result.sources.single().analysis)
        assertIs<EvidenceSheet.Unreadable>(claude.calls.single().second.single().sheet)
    }

    @Test
    fun `note longer than the limit is rejected before calling AI`() {
        match(1, "기록.xlsx")
        val failure = assertFailsWith<ResponseStatusException> { service.recommend(ownerId, clubId, "가".repeat(2001)) }
        assertEquals(HttpStatus.BAD_REQUEST, failure.statusCode)
        assertTrue(claude.calls.isEmpty())
    }

    @Test
    fun `applying ratings updates only the chosen active members atomically`() {
        val applied = memberService.applyRatings(ownerId, clubId, mapOf(ids[0] to 70, ids[1] to 30))
        assertEquals(listOf(70, 30), applied.map { it.rating })
        assertEquals(70, members.findById(ids[0]).orElseThrow().rating)
        assertEquals(60, members.findById(ids[2]).orElseThrow().rating)

        memberService.remove(ownerId, clubId, ids[3])
        val removed = assertFailsWith<ResponseStatusException> { memberService.applyRatings(ownerId, clubId, mapOf(ids[2] to 90, ids[3] to 90)) }
        assertEquals(HttpStatus.NOT_FOUND, removed.statusCode)
        assertEquals(60, members.findById(ids[2]).orElseThrow().rating)

        val outsider = users.save(User("Outsider")).id!!
        assertFailsWith<ResponseStatusException> { memberService.applyRatings(outsider, clubId, mapOf(ids[0] to 10)) }
        assertFailsWith<ResponseStatusException> { memberService.applyRatings(ownerId, clubId, mapOf(ids[0] to 101)) }
    }
}
