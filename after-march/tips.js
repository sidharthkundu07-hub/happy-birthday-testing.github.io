/* Study advice. General tips rotate daily; subject tips sit beside each subject. */
const TIPS = {
  how: {
    learn: 'Read the NCERT section once. Close the book and write what you remember. Then solve its questions without looking.',
    revise: 'Do not reread. Write the main points or formulas from memory, check what you missed, then solve five questions.',
    practise: 'Previous year questions only. Time yourself at about two minutes a mark.',
    final: 'Your own notes, formula list and mistake book only. Nothing new today.',
    paper: 'Three hours, desk clear, phone in another room. Take a break, then mark it strictly with the official marking scheme.'
  },
  bySubject: {
    maths: { learn: 'Cover the solved examples and do them yourself. Then the exercise. Mark every sum you could not start.', revise: 'Write the formulas from memory, then solve the sums you marked last time and three new ones.' },
    english: { learn: 'Read it once, then write the main points from memory. Finish with one full answer or exercise by hand.', revise: 'Write one full answer or exercise from memory by hand. Check format, spelling and key points.' },
    hindi: { learn: 'Read it once, then write the main points from memory. Finish with one full answer or exercise by hand.', revise: 'Write one full answer or exercise from memory by hand. Check format, spelling and key points.' },
    bengali: { learn: 'Read it once, then write the main points from memory. Finish with one full answer or exercise by hand.', revise: 'Write one full answer or exercise from memory by hand. Check format, spelling and key points.' }
  },
  general: [
    'Test yourself before you reread. Pulling an answer out of memory is what makes it stick.',
    'At 90 and above, marks come from fixing mistakes, not from reading more. Write down every mark you lose.',
    'Start with the block you least want to do. It gets heavier the longer it waits.',
    'Put the phone in another room, not face down on the desk.',
    'Mark your own papers with the CBSE marking scheme. It gives marks for steps and keywords, so learn what it looks for.',
    'Sleep eight hours. What you studied today is stored tonight.',
    'Explain a topic out loud as if to a classmate. The place where you get stuck is what to study next.',
    'Three marks usually means three points. Number them so the examiner can find each one.',
    'In a full paper, keep the last fifteen minutes for checking. Practise that too, not only the questions.',
    'Finish the NCERT examples, exercises and in-text questions before you open a guide book.',
    'Missed a day? Do not try to do double. The timetable has already moved the work.',
    'Read the whole question and underline what is asked: state, explain, compare or prove. Each wants a different answer.',
    'Use the fifteen minutes of reading time to choose your order, starting with the section you are surest of.',
    'Make one page per chapter with only what you keep forgetting. That page is your last-day revision.',
    'Mix subjects through the day. It feels harder than one long session and you remember more.',
    'Protect the 20 internal marks. Submit files and projects on time. They count as much as a quarter of the paper.',
    'A ten minute walk between blocks does more for the next one than ten minutes of scrolling.',
    'When you get something wrong, write why: did not know it, silly slip, forgot it, or ran out of time. Each has a different fix.'
  ],
  subjects: {
    maths: ['Write the formula first, then substitute. Steps earn marks even if the last line is wrong.', 'Do every NCERT example as well as the exercises.', 'Learn the proofs in Triangles and Circles until you can write them with a blank page.', 'Keep a list of silly slips: signs, units, copying the question wrong. Read it before every paper.', 'In case study questions the last part usually has a choice. Read both before starting.'],
    science: ['The paper is split into Biology, Chemistry and Physics. Write each answer in its own section, because answers in the wrong section may not be marked.', 'Draw ray diagrams, circuits and biology figures from memory, with labels and arrows.', 'Balance every chemical equation and add states where asked.', 'In numericals write: given, formula, substitution, answer with unit.', 'For reasoning questions, give the cause and then the result. One without the other loses marks.'],
    english: ['Practise the letter and the paragraph on a timer. Format marks are free if you never forget them.', 'For literature answers, name the character, make the point, then prove it from the text.', 'Stay near the word limit. Extra lines cost time and earn nothing.', 'Learn each poem\'s theme and two poetic devices with the exact line.', 'Do one unseen passage every few days instead of ten in the last week.'],
    sst: ['Write in points with a keyword at the start of each. A five mark answer needs five clear points.', 'The paper is divided by subject. Keep History, Geography, Civics and Economics answers in their own sections.', 'Do one map every three days. Map marks are the easiest in the paper.', 'Learn dates as a story in order, not as a list.', 'NCERT box items and source extracts are used for source-based questions. Read them.'],
    hindi: ['Grammar is the most certain part of the paper. Do a little daily.', 'Practise letter and paragraph formats by hand, in full.', 'For textbook answers, learn the message of each chapter and two supporting points.', 'Check spelling and matras in the last ten minutes.'],
    bengali: ['Grammar is the most certain part of the paper. Do a little daily.', 'Write full answers by hand. Speed in the script matters.', 'Learn the message of each piece and two supporting points.'],
    computer: ['Employability skills are quick marks. Finish them early.', 'Write definitions with one example each.', 'Trace code or queries by hand on paper, the way you will in the exam.']
  }
};
