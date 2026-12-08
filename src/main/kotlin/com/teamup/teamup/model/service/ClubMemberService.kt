package com.teamup.teamup.model.service

import com.teamup.teamup.model.entity.ClubMember
import com.teamup.teamup.model.repository.ClubMemberRepository
import com.teamup.teamup.model.repository.ClubRepository
import com.teamup.teamup.model.repository.ClubMembershipRepository
import com.teamup.teamup.model.repository.UserRepository
import com.teamup.teamup.view.ClubMemberResponse
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

data class NewClubMember(val name: String, val position: String, val rating: Int, val age: Int?, val notes: String?)

@Service
class ClubMemberService(
    private val clubRepository: ClubRepository,
    private val memberRepository: ClubMemberRepository,
    private val memberships: ClubMembershipRepository,
    private val users: UserRepository,
) {
    @Transactional(isolation = Isolation.READ_COMMITTED)
    fun saveMyProfile(userId: Long, clubId: Long, input: NewClubMember): ClubMemberResponse {
        val club = clubRepository.findForUpdate(clubId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        if (club.owner.id != userId && !memberships.existsByClubIdAndUserId(clubId, userId)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        }
        val existing = memberRepository.findByClubIdAndUserId(clubId, userId)
        if (existing != null) {
            if (!existing.active) throw ResponseStatusException(HttpStatus.CONFLICT, "Member is inactive")
            existing.updateDetails(input.name, input.position, input.rating, input.age, input.notes)
            return toResponse(existing, clubId)
        }
        val user = users.findById(userId).orElseThrow { ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found") }
        val member = memberRepository.save(ClubMember(club, input.name, input.position, input.rating, input.age, input.notes, user))
        return toResponse(member, clubId)
    }
    @Transactional(isolation = Isolation.READ_COMMITTED)
    fun createBulk(ownerId: Long, clubId: Long, requests: List<NewClubMember>): List<ClubMemberResponse> {
        val club = clubRepository.findManagedForUpdate(clubId, ownerId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        return requests.map { request ->
            val member = memberRepository.save(ClubMember(club, request.name, request.position, request.rating, request.age, request.notes))
            toResponse(member, clubId)
        }
    }
    /** Applies manager-approved ratings (for example AI recommendations) to active members in one transaction. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    fun applyRatings(managerId: Long, clubId: Long, ratings: Map<Long, Int>): List<ClubMemberResponse> {
        if (clubRepository.findManagedForUpdate(clubId, managerId) == null) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        }
        if (ratings.isEmpty() || ratings.size > 100 || ratings.any { (id, rating) -> id <= 0 || rating !in 1..100 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid ratings")
        }
        val members = memberRepository.findAllByClubIdAndActiveTrueAndIdIn(clubId, ratings.keys)
        if (members.size != ratings.size) throw ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found")
        val byId = members.associateBy { checkNotNull(it.id) }
        return ratings.map { (id, rating) ->
            val member = byId.getValue(id)
            member.updateDetails(member.name, member.position, rating, member.age, member.notes)
            toResponse(member, clubId)
        }
    }

    @Transactional(readOnly = true)
    fun validateParticipants(ownerId: Long, clubId: Long, memberIds: List<Long?>): List<ClubMemberResponse> {
        if (clubRepository.findManaged(clubId, ownerId) == null && !memberships.existsByClubIdAndUserId(clubId, ownerId)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        }
        if (memberIds.isEmpty() || memberIds.any { it == null || it <= 0 } || memberIds.distinct().size != memberIds.size) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Select unique, positive member IDs")
        }
        val ids = memberIds.filterNotNull()
        val members = memberRepository.findAllByClubIdAndActiveTrueAndIdIn(clubId, ids)
        if (members.size != ids.size) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "All participants must be active members of this club")
        }
        val membersById = members.associateBy { checkNotNull(it.id) }
        return ids.map { toResponse(membersById.getValue(it), clubId) }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    fun remove(managerId: Long, clubId: Long, memberId: Long) {
        val club = clubRepository.findManagedForUpdate(clubId, managerId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        val member = memberRepository.findForUpdate(memberId, clubId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found")
        if (member.removed) return
        member.user?.id?.let { targetId ->
            if (targetId == managerId) throw ResponseStatusException(HttpStatus.CONFLICT, "본인은 모임 탈퇴를 이용해 주세요.")
            // A co-manager removing the representative takes over the legacy owner reference.
            if (club.owner.id == targetId) club.owner = users.getReferenceById(managerId)
            memberships.findByClubIdAndUserId(clubId, targetId)?.let { memberships.delete(it) }
        }
        member.removeFromRoster()
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    fun deactivate(ownerId: Long, clubId: Long, memberId: Long): ClubMemberResponse {
        if (clubRepository.findManagedForUpdate(clubId, ownerId) == null) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        }
        val member = memberRepository.findByIdAndClubIdAndRemovedFalse(memberId, clubId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found")
        member.deactivate()
        return toResponse(member, clubId)
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    fun update(
        ownerId: Long,
        clubId: Long,
        memberId: Long,
        name: String,
        position: String,
        rating: Int,
        age: Int?,
        notes: String?,
    ): ClubMemberResponse {
        if (clubRepository.findManagedForUpdate(clubId, ownerId) == null) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        }
        val member = memberRepository.findByIdAndClubIdAndRemovedFalse(memberId, clubId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found")
        member.updateDetails(name, position, rating, age, notes)
        return toResponse(member, clubId)
    }

    @Transactional(readOnly = true)
    fun getMembers(ownerId: Long, clubId: Long, active: Boolean? = null): List<ClubMemberResponse> {
        val isOwner = clubRepository.findManaged(clubId, ownerId) != null
        if (!isOwner && !memberships.existsByClubIdAndUserId(clubId, ownerId)) throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        val members = if (active == null) {
            memberRepository.findAllByClubIdAndRemovedFalseOrderByIdDesc(clubId)
        } else {
            memberRepository.findAllByClubIdAndRemovedFalseAndActiveOrderByIdDesc(clubId, active)
        }
        return members.map { member ->
            val own = member.user?.id == ownerId
            toResponse(member, clubId).copy(mine = own)
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    fun create(ownerId: Long, clubId: Long, name: String, position: String, rating: Int, age: Int?, notes: String?): ClubMemberResponse {
        val club = clubRepository.findManagedForUpdate(clubId, ownerId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found")
        val member = memberRepository.save(ClubMember(club, name, position, rating, age, notes))
        return toResponse(member, clubId)
    }

    private fun toResponse(member: ClubMember, clubId: Long): ClubMemberResponse =
        ClubMemberResponse(
            checkNotNull(member.id), clubId, member.name, member.position,
            member.rating, member.age, member.notes, member.active, departed = member.departed,
        )
}
