package com.teamup.teamup.view

import java.time.Instant

enum class RecordSheetAnalysis { FULL, PARTIAL, UNREADABLE }

data class RatingRecommendationSource(
    val matchId: Long,
    val playedAt: Instant,
    val fileName: String,
    val analysis: RecordSheetAnalysis,
)

data class RatingRecommendationItem(
    val memberId: Long,
    val name: String,
    val position: String,
    val currentRating: Int,
    val recommendedRating: Int,
)

data class RatingRecommendationResponse(
    val sources: List<RatingRecommendationSource>,
    val recommendations: List<RatingRecommendationItem>,
)
