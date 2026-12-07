package com.sunshinefps.catalog.internal.web;

import com.sunshinefps.catalog.internal.service.SubjectService;
import com.sunshinefps.catalog.internal.web.dto.SubjectInput;
import com.sunshinefps.catalog.internal.web.dto.SubjectResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin/subjects")
public class AdminSubjectController {

    private final SubjectService subjectService;

    public AdminSubjectController(SubjectService subjectService) {
        this.subjectService = subjectService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SubjectResponse create(@Valid @RequestBody SubjectInput input) {
        return subjectService.create(input);
    }

    @PutMapping("/{subjectId}")
    public SubjectResponse update(
            @PathVariable Long subjectId, @Valid @RequestBody SubjectInput input) {
        return subjectService.update(subjectId, input);
    }

    @DeleteMapping("/{subjectId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long subjectId) {
        subjectService.delete(subjectId);
    }
}
