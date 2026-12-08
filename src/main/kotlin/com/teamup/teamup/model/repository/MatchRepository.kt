package com.teamup.teamup.model.repository

import com.teamup.teamup.model.entity.MatchRecord
import com.teamup.teamup.model.entity.MatchRecordSheet
import com.teamup.teamup.model.entity.MatchTeam
import com.teamup.teamup.model.entity.MatchTeamMember
import org.springframework.data.domain.Pageable
import org.springframework.data.domain.Slice
import org.springframework.data.jpa.repository.EntityGraph
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface MatchRepository : JpaRepository<MatchRecord, Long> {
    fun findByClubIdAndRequestId(clubId: Long, requestId: String): MatchRecord?
    fun findByAttendanceVoteId(attendanceVoteId: Long): MatchRecord?
    fun findAllByAttendanceVoteIdIn(attendanceVoteIds: Collection<Long>): List<MatchRecord>
    fun findByIdAndClubId(id: Long, clubId: Long): MatchRecord?
    fun existsByIdAndClubId(id: Long, clubId: Long): Boolean
    @EntityGraph(attributePaths = ["attendanceVote"])
    fun findAllByClubIdOrderByPlayedAtDescIdDesc(clubId: Long, pageable: Pageable): Slice<MatchRecord>
    @Query("""select m from MatchRecord m where m.club.id = :clubId
        and exists (select s.matchId from MatchRecordSheet s where s.matchId = m.id)
        order by m.playedAt desc, m.id desc""")
    fun findRecentWithRecordSheets(clubId: Long, pageable: Pageable): List<MatchRecord>
}

interface MatchTeamRepository : JpaRepository<MatchTeam, Long>

interface MatchRecordSheetRepository : JpaRepository<MatchRecordSheet, Long>

interface MatchTeamMemberRepository : JpaRepository<MatchTeamMember, Long> {
    @EntityGraph(attributePaths = ["team"])
    fun findAllByMatchIdOrderByTeamTeamNumberAscIdAsc(matchId: Long): List<MatchTeamMember>
}
