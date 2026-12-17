package com.example.contentlab;

import com.example.contentlab.dto.ContentResponse;
import com.example.contentlab.entity.Content;
import com.example.contentlab.repository.ContentRepository;
import com.example.contentlab.repository.RecommendationHistoryRepository;
import com.example.contentlab.service.AiRecommendationClient;
import com.example.contentlab.service.ContentService;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;

import java.sql.ResultSet;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ContentSearchTests {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ContentRepository repository = mock(ContentRepository.class);
    private final ContentService service = new ContentService(repository,
            mock(RecommendationHistoryRepository.class), jdbc, mock(AiRecommendationClient.class));

    @Test
    void bindsNormalizedKeywordAndPreservesWindowCountAndNulls() throws Exception {
        ResultSet rows = mock(ResultSet.class);
        when(rows.next()).thenReturn(true, false);
        when(rows.getLong("total_count")).thenReturn(182L);
        when(rows.getLong("id")).thenReturn(7L);
        when(rows.getString("type")).thenReturn("movie");
        when(rows.getString("title")).thenReturn("The");
        doAnswer(call -> call.<ResultSetExtractor<Page<ContentResponse>>>getArgument(1).extractData(rows))
                .when(jdbc).query(contains("COUNT(*) OVER"), any(ResultSetExtractor.class),
                        eq("%the%"), eq("%the%"), eq(100));
        var page = service.searchContents(" The ", "", null, "popularity", -1, 101);
        assertEquals(182, page.getTotalElements());
        assertEquals(2, page.getTotalPages());
        assertEquals(0, page.getNumber());
        assertEquals(100, page.getSize());
        assertEquals("The", page.getContent().getFirst().title());
        assertNull(page.getContent().getFirst().rating());
        verifyNoInteractions(repository);
    }

    @Test
    void emptyFirstPageHasZeroTotal() throws Exception {
        var rows = mock(ResultSet.class);
        doAnswer(call -> call.<ResultSetExtractor<Page<ContentResponse>>>getArgument(1).extractData(rows))
                .when(jdbc).query(anyString(), any(ResultSetExtractor.class), eq("%missing%"), eq("%missing%"), eq(20));
        var page = service.searchContents("missing", null, null, "popularity", 0, 20);
        assertEquals(0, page.getTotalElements());
        assertTrue(page.isEmpty());
    }

    @Test
    void laterPagesFiltersAndAlternateSortsRetainTheSpecificationPath() {
        doReturn(Page.<Content>empty()).when(repository)
                .findAll(any(Specification.class), any(Pageable.class));
        service.searchContents("의", null, null, "popularity", 1, 20);
        service.searchContents("의", "movie", null, "popularity", 0, 20);
        service.searchContents("의", null, "넷플릭스", "popularity", 0, 20);
        service.searchContents("의", null, null, "title", 0, 20);
        service.searchContents("의", null, null, "rating", 0, 20);
        verify(repository, times(5)).findAll(any(Specification.class), any(Pageable.class));
        verifyNoInteractions(jdbc);
    }
}
