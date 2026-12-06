// Data for {{ID}}: learning objectives, glossary (tooltips + glossary page), flashcards, quiz.
// See references/quiz-and-cards.md. Strings may contain simple HTML and KaTeX \\( ... \\) (double the backslashes).
// src: where in the course materials this comes from, e.g. 'Lecture 3 slides, p. 12'. Learners use it to check.
COURSE.register({
  id: '{{ID}}',
  objectives: [
    // { id: 'o1', text: 'one official learning objective, in plain words' }
  ],
  glossary: [
    // { term: 'display name in the site language', en: 'English key used by data-en', def: 'one plain sentence' }
  ],
  cards: [
    // { front: 'term or question', back: 'short answer', hint: 'optional', src: '...' }
  ],
  quiz: [
    // multiple choice: answer is the 0-based index; why[i] explains option i (the right one too); explain = the reasoning
    // { set: '1', obj: 'o1', q: '...', options: ['...', '...', '...', '...'], answer: 2, why: ['...', '...', '...', '...'], explain: '...', src: '...', hint: 'optional' }
    // open question: no options; answer is the model answer; rubric = the points a strong answer must make (self-check)
    // { set: '1', obj: 'o1', q: '...', answer: '...', rubric: ['...', '...'], explain: 'optional', src: '...' }
    // pretest (shown before the lesson in <div class="quiz" data-set="pre">): use set: 'pre'
  ]
});
