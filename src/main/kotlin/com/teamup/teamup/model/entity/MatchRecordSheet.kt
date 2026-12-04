package com.teamup.teamup.model.entity

import jakarta.persistence.*

@Entity
@Table(name = "match_record_sheets")
class MatchRecordSheet(
    @field:Id @field:Column(name = "match_id")
    val matchId: Long,
    @field:Column(name = "file_name", nullable = false)
    val fileName: String,
    @field:Column(name = "media_type", nullable = false, length = 100)
    val mediaType: String,
    @field:Lob @field:Column(nullable = false, columnDefinition = "MEDIUMBLOB")
    val contents: ByteArray,
)
