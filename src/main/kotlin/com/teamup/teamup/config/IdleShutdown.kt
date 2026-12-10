package com.teamup.teamup.config

import jakarta.annotation.PostConstruct
import jakarta.annotation.PreDestroy
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.boot.ExitCodeGenerator
import org.springframework.boot.SpringApplication
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.ConfigurableApplicationContext
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter
import java.time.Duration
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.system.exitProcess

/** Counts in-flight requests and remembers when the last one started or finished. */
class IdleTracker(private val now: () -> Long = System::nanoTime) {
    private val active = AtomicInteger()
    @Volatile private var lastActivity = now()

    fun started() { active.incrementAndGet(); lastActivity = now() }
    fun finished() { lastActivity = now(); active.decrementAndGet() }
    fun isIdleFor(limit: Duration): Boolean = active.get() == 0 && now() - lastActivity >= limit.toNanos()
}

/**
 * Stops the process after a period without HTTP requests so the Fly.io machine stops and is restarted on the next request.
 * Enabled only when `TEAMUP_IDLE_SHUTDOWN_MINUTES` (teamup.idle-shutdown-minutes) is set; local runs are unaffected.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@ConditionalOnProperty("teamup.idle-shutdown-minutes")
class IdleShutdown(
    @Value("\${teamup.idle-shutdown-minutes}") minutes: Long,
    private val context: ConfigurableApplicationContext,
) : OncePerRequestFilter() {
    private val log = LoggerFactory.getLogger(javaClass)
    private val limit = Duration.ofMinutes(minutes.coerceAtLeast(1))
    private val tracker = IdleTracker()
    private val checker = Executors.newSingleThreadScheduledExecutor { Thread(it, "idle-shutdown").apply { isDaemon = true } }

    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, chain: FilterChain) {
        tracker.started()
        try { chain.doFilter(request, response) } finally { tracker.finished() }
    }

    @PostConstruct
    fun start() {
        log.info("Idle shutdown enabled after {} minutes without requests", limit.toMinutes())
        checker.scheduleWithFixedDelay({
            if (tracker.isIdleFor(limit)) {
                log.info("No requests for {} minutes; shutting down so the machine can stop", limit.toMinutes())
                checker.shutdown()
                // Exit code 0 keeps Fly's on-failure restart policy from restarting the machine immediately.
                Thread { exitProcess(SpringApplication.exit(context, ExitCodeGenerator { 0 })) }.start()
            }
        }, 1, 1, TimeUnit.MINUTES)
    }

    @PreDestroy
    fun stop() { checker.shutdownNow() }
}
