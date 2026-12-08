package com.teamup.teamup.controller

import jakarta.validation.Valid
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.Size

data class MemberRatingInput(
    @field:Min(1)
    val memberId: Long,
    @field:Min(1)
    @field:Max(100)
    val rating: Int,
)

data class ApplyRatingsRequest(
    @field:Size(min = 1, max = 100)
    @field:Valid
    val ratings: List<@Valid MemberRatingInput>,
)
