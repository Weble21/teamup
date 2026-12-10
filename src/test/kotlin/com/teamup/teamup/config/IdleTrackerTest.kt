package com.teamup.teamup.config

import org.junit.jupiter.api.Test
import java.time.Duration
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class IdleTrackerTest {
    private var clock = 0L
    private val tracker = IdleTracker { clock }
    private val limit = Duration.ofMinutes(30)

    @Test
    fun `becomes idle only after the limit passes with no request in flight`() {
        clock += Duration.ofMinutes(29).toNanos()
        assertFalse(tracker.isIdleFor(limit))
        clock += Duration.ofMinutes(1).toNanos()
        assertTrue(tracker.isIdleFor(limit))
    }

    @Test
    fun `a long request keeps the app alive and the timer restarts when it finishes`() {
        tracker.started()
        clock += Duration.ofMinutes(40).toNanos()
        assertFalse(tracker.isIdleFor(limit))
        tracker.finished()
        clock += Duration.ofMinutes(29).toNanos()
        assertFalse(tracker.isIdleFor(limit))
        clock += Duration.ofMinutes(1).toNanos()
        assertTrue(tracker.isIdleFor(limit))
    }
}
