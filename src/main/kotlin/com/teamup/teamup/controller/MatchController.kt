package com.teamup.teamup.controller

import com.teamup.teamup.model.service.MatchService
import com.teamup.teamup.view.MatchPageResponse
import com.teamup.teamup.view.MatchResponse
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.http.CacheControl
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.core.user.OAuth2User
import org.springframework.web.bind.annotation.*
import org.springframework.web.multipart.MultipartFile
import org.springframework.web.server.ResponseStatusException
import java.net.URI

@RestController
@RequestMapping("/api/clubs/{clubId}/matches")
class MatchController(private val service: MatchService) {
    private fun userId(principal: OAuth2User?): Long = principal?.name?.toLongOrNull()?.takeIf { it > 0 }
        ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required")

    @PostMapping
    fun confirm(@AuthenticationPrincipal principal: OAuth2User?, @PathVariable clubId: Long, @Valid @RequestBody request: CreateMatchRequest): ResponseEntity<MatchResponse> {
        val result = service.confirm(userId(principal), clubId, request.requestId, request.memberIds, request.teams, request.playedAt, request.memo, request.attendanceVoteId)
        return ResponseEntity.created(URI.create("/api/clubs/$clubId/matches/${result.id}")).body(result)
    }

    @GetMapping
    fun list(@AuthenticationPrincipal principal: OAuth2User?, @PathVariable clubId: Long,
             @RequestParam(defaultValue = "0") page: Int, @RequestParam(defaultValue = "20") size: Int): MatchPageResponse =
        service.list(userId(principal), clubId, page, size)

    @GetMapping("/{matchId}")
    fun detail(@AuthenticationPrincipal principal: OAuth2User?, @PathVariable clubId: Long, @PathVariable matchId: Long): MatchResponse =
        service.detail(userId(principal), clubId, matchId)

    @GetMapping("/{matchId}/record-sheet")
    fun recordSheet(@AuthenticationPrincipal principal: OAuth2User?, @PathVariable clubId: Long, @PathVariable matchId: Long): ResponseEntity<ByteArray> {
        val sheet = service.recordSheet(userId(principal), clubId, matchId)
            ?: return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build()
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .contentType(MediaType.parseMediaType(sheet.mediaType))
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(sheet.fileName, Charsets.UTF_8).build().toString())
            .body(sheet.contents)
    }

    @PutMapping("/{matchId}/record-sheet", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun saveRecordSheet(@AuthenticationPrincipal principal: OAuth2User?, @PathVariable clubId: Long, @PathVariable matchId: Long,
                        @RequestParam file: MultipartFile) {
        service.saveRecordSheet(userId(principal), clubId, matchId, file.originalFilename.orEmpty(), file.bytes)
    }
}
