package com.teamup.teamup.controller

import com.teamup.teamup.model.service.RatingRecommendationService
import com.teamup.teamup.view.RatingRecommendationResponse
import jakarta.validation.Valid
import jakarta.validation.constraints.Size
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.core.user.OAuth2User
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException

data class RatingRecommendationRequest(@field:Size(max = RatingRecommendationService.MAX_NOTE_LENGTH) val note: String? = null)

@RestController
@RequestMapping("/api/clubs/{clubId}/rating-recommendations")
class RatingRecommendationController(private val service: RatingRecommendationService) {
    @PostMapping
    fun recommend(
        @AuthenticationPrincipal principal: OAuth2User?,
        @PathVariable clubId: Long,
        @Valid @RequestBody request: RatingRecommendationRequest,
    ): RatingRecommendationResponse = service.recommend(
        principal?.name?.toLongOrNull()?.takeIf { it > 0 }
            ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"),
        clubId, request.note,
    )
}
