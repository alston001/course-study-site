COURSE.register({
  id: 'w01',
  // src values below are placeholders for this sample; in a real site they name the learner's own files.
  objectives: [
    { id: 'o1', text: 'Explain what popular sovereignty means and why it threatened monarchies.' },
    { id: 'o2', text: 'Put the American, French and Haitian revolutions in order and link them.' }
  ],
  glossary: [
    { term: 'popular sovereignty', en: 'Popular sovereignty', def: 'The idea that a government gets its authority from the people it rules.' },
    { term: 'divine right', en: 'Divine right', def: 'The claim that a monarch rules by the will of God and answers to no one on earth.' }
  ],
  cards: [
    { front: 'Popular sovereignty', back: 'Power comes from the people, not from a crown or from God.', src: 'Week 1 slides, slide 4' },
    { front: 'Which came first: the French Revolution or the Haitian uprising?', back: 'The French Revolution (1789); the Saint-Domingue uprising began in 1791.', src: 'Week 1 reading, p. 23' }
  ],
  quiz: [
    { set: '1', obj: 'o1', src: 'Week 1 slides, slides 4 to 6', q: 'Which idea did the American and French revolutions share?', options: ['Divine right of kings', 'Popular sovereignty', 'A return to feudal duties', 'Rule by the church'], answer: 1,
      why: ['Divine right is what both revolutions rejected.', 'Both claimed that authority comes from the people.', 'Feudal duties were being abolished, not restored.', 'Neither revolution put the church in charge; France later seized church land.'],
      explain: 'Look at who each revolution said power belongs to. Both answered "the people".' },
    { set: '1', obj: 'o2', src: 'Week 1 reading, p. 23', q: 'In which year did the Saint-Domingue uprising begin?', options: ['1776', '1789', '1791', '1804'], answer: 2,
      why: ['1776 is the American Declaration of Independence.', '1789 is the start of the French Revolution.', 'The uprising began in August 1791.', '1804 is when Haiti declared independence, the end of the story.'],
      explain: 'The uprising followed the French Revolution by two years, and independence came thirteen years later.' },
    { set: '1', obj: ['o1', 'o2'], src: 'Week 1 reading, pp. 22 to 24', q: 'In two or three sentences: why did a revolution in France matter to enslaved people in the Caribbean?', answer: 'The Declaration of the Rights of Man said all men are born free and equal. Enslaved people in Saint-Domingue took that claim literally, which exposed the contradiction of a free republic holding colonies of slaves.', rubric: ['Names the Declaration of the Rights of Man (or its claim that all men are born free and equal)', 'Says enslaved people applied that claim to themselves', 'Points out the contradiction of a free republic that holds slaves'] }
  ]
});
