package com.teamup.teamup.controller

import com.teamup.teamup.config.SecurityConfig
import com.teamup.teamup.model.auth.SocialOAuth2UserService
import com.teamup.teamup.model.auth.SocialOidcUserService
import com.teamup.teamup.model.service.ClubMemberService
import com.teamup.teamup.model.service.RatingRecommendationService
import com.teamup.teamup.view.RatingRecommendationResponse
import org.junit.jupiter.api.Test
import org.mockito.Mockito.`when`
import org.mockito.Mockito.verify
import org.mockito.Mockito.verifyNoInteractions
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository
import org.springframework.security.oauth2.core.user.DefaultOAuth2User
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@WebMvcTest(RatingRecommendationController::class, ClubMemberController::class)
@Import(SecurityConfig::class)
@ActiveProfiles("oauth")
class RatingRecommendationControllerTest {
    @Autowired lateinit var mvc: MockMvc
    @MockitoBean lateinit var service: RatingRecommendationService
    @MockitoBean lateinit var members: ClubMemberService
    @MockitoBean lateinit var oauth2UserService: SocialOAuth2UserService
    @MockitoBean lateinit var oidcUserService: SocialOidcUserService
    @MockitoBean lateinit var registrations: ClientRegistrationRepository

    private fun login() = oauth2Login().oauth2User(DefaultOAuth2User(
        listOf(SimpleGrantedAuthority("ROLE_USER")), mapOf("userId" to "7"), "userId",
    ))

    @Test
    fun `recommendation requires login and csrf and passes the note`() {
        val path = "/api/clubs/3/rating-recommendations"
        val body = """{"note":"수비 좋아짐"}"""
        mvc.perform(post(path).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnauthorized)
        mvc.perform(post(path).with(login()).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden)
        verifyNoInteractions(service)
        `when`(service.recommend(7, 3, "수비 좋아짐")).thenReturn(RatingRecommendationResponse(emptyList(), "요약", emptyList()))
        mvc.perform(post(path).with(login()).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk).andExpect(jsonPath("$.summary").value("요약"))
        verify(service).recommend(7, 3, "수비 좋아짐")
    }

    @Test
    fun `recommendation note longer than the limit is rejected`() {
        mvc.perform(post("/api/clubs/3/rating-recommendations").with(login()).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"note":"${"가".repeat(2001)}"}"""))
            .andExpect(status().isBadRequest)
        verifyNoInteractions(service)
    }

    @Test
    fun `applying ratings validates the body before calling the service`() {
        val path = "/api/clubs/3/members/ratings"
        for (body in listOf("""{"ratings":[]}""", """{"ratings":[{"memberId":5,"rating":0}]}""",
            """{"ratings":[{"memberId":5,"rating":50},{"memberId":5,"rating":60}]}""")) {
            mvc.perform(patch(path).with(login()).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest)
        }
        verifyNoInteractions(members)
        mvc.perform(patch(path).with(login()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"ratings":[{"memberId":5,"rating":70},{"memberId":6,"rating":30}]}""")).andExpect(status().isOk)
        verify(members).applyRatings(7, 3, mapOf(5L to 70, 6L to 30))
    }
}
