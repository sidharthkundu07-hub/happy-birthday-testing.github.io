/* Starting plan. Loaded once, the first time the app is opened on a device.
   k: "official" = published date, "check" = not confirmed yet, "target" = suggested date. */
const PLAN_VERSION = 1;
const s = (d, k, t, n = '') => ({ d, k, t, n });
const STARTING_PLAN = [
  { id: 'boards', name: 'Board exams', color: '#e4572e', start: '2026-12-24', why: 'First priority until the last paper. Nothing else gets to compete with this.', steps: [
    s('2027-01-15', 'target', 'Finish the syllabus and list weak chapters'),
    s('2027-01-31', 'target', 'Redo every weak chapter once'),
    s('2027-02-10', 'target', 'Five full sample papers, timed'),
    s('2027-02-13', 'check', 'Practicals and internals finished', 'CBSE window is 1 January to 13 February. Your school sets the exact day.'),
    s('2027-02-16', 'official', 'Board exams begin', 'CBSE Class 10 date sheet. Change this if you are on another board.'),
    s('2027-03-09', 'official', 'Last board paper', 'CBSE Class 10 date sheet. Change this if your last subject is earlier.') ] },
  { id: 'class11', name: 'Class 11', color: '#2f6fde', start: '2027-03-15', why: 'Runs all year underneath everything else. Falling behind here is the hardest thing to undo.', steps: [
    s('2027-03-28', 'target', 'Confirm stream and subjects, get the books'),
    s('2027-04-10', 'target', 'Set fixed weekly hours for each subject'),
    s('2027-05-23', 'target', 'Catch up on chapters missed around the AP exam'),
    s('2027-07-31', 'target', 'First full revision of everything taught so far'),
    s('2027-09-15', 'check', 'Half-yearly exams', 'Replace with the date from your school calendar.'),
    s('2027-12-12', 'target', 'Second full revision') ] },
  { id: 'ap', name: 'AP exams', color: '#7a4cc2', start: '2027-01-02', why: 'Computer Science A first. Registration closes three days after boards end, so the seat has to be sorted now.', steps: [
    s('2027-01-05', 'check', 'Ask an AP test centre if they still have a 2027 seat', 'One email. Ask about the late fee and their own cut-off, which can be earlier than the official one.'),
    s('2027-01-20', 'target', 'Decide: sit CSA in May 2027 or May 2028', 'If no seat is available, move this whole goal to 2028.'),
    s('2027-03-12', 'check', 'Final AP ordering deadline', 'From a College Board flyer. Confirm with your test centre.'),
    s('2027-03-20', 'target', 'CSA diagnostic paper, list weak units'),
    s('2027-04-04', 'target', 'Unit 1 and 2: objects, methods, selection, iteration'),
    s('2027-04-14', 'target', 'Unit 3: class creation'),
    s('2027-04-26', 'target', 'Unit 4: data collections'),
    s('2027-05-08', 'target', 'Two full mock papers with free response, timed'),
    s('2027-05-12', 'official', 'AP Computer Science A exam') ] },
  { id: 'sat', name: 'SAT', color: '#0a8f8a', start: '2027-04-05', why: 'June fits best. The March test sits inside boards and the 1 May test is eleven days before AP CSA.', steps: [
    s('2027-04-11', 'target', 'Full practice test in Bluebook for a baseline score'),
    s('2027-04-18', 'target', 'Register for the 5 June test', 'Seats fill early. Official deadline is 21 May.'),
    s('2027-05-21', 'official', 'Registration deadline for the June SAT'),
    s('2027-05-23', 'target', 'Second practice test, fix the two weakest areas'),
    s('2027-05-31', 'target', 'Third practice test under real timing'),
    s('2027-06-05', 'official', 'SAT test day'),
    s('2027-08-28', 'check', 'Second attempt if you want one', 'College Board lists this date as anticipated, not final.') ] },
  { id: 'research', name: 'Research paper', color: '#b0327f', start: '2027-05-15', why: 'The real experiments come first. The paper is only as good as the data behind it.', steps: [
    s('2027-05-30', 'target', 'Phase 3: finish firmware and logging scripts on both boards'),
    s('2027-06-20', 'target', 'Run all benchmarks and keep every raw log'),
    s('2027-07-04', 'target', 'Failure analysis and final graphs'),
    s('2027-07-25', 'target', 'Complete first draft in IEEE format'),
    s('2027-08-08', 'target', 'Review by a teacher or mentor'),
    s('2027-08-22', 'target', 'Submit to a journal or conference', 'Check that it is indexed and peer reviewed before paying any fee.'),
    s('2027-09-01', 'check', 'Check if IRIS National Fair submissions are open', 'The 2025 cycle took submissions in September.') ] },
  { id: 'patent', name: 'Fortis patent', color: '#a86b00', start: '2027-03-15', why: 'File before you show it to anyone. A public demo, pitch or paper can cost you the patent.', steps: [
    s('2027-03-21', 'target', 'Start a dated invention logbook'),
    s('2027-04-18', 'target', 'Search existing patents and note what is different about yours'),
    s('2027-05-23', 'target', 'Working breadboard version with photos and readings'),
    s('2027-06-13', 'target', 'Draft the provisional specification with drawings', 'Get a patent agent or your school to read it.'),
    s('2027-06-27', 'target', 'File the provisional application', 'Must happen before the Eureka entry. Online filing fee for an individual is listed as ₹1,600. Confirm on ipindia.gov.in.'),
    s('2028-06-01', 'target', 'File the complete specification', 'Legal limit is 12 months from your actual provisional filing date. No extension.') ] },
  { id: 'eureka', name: 'Eureka! Junior', color: '#c93545', start: '2027-06-01', why: 'New entry for 2027. The prototype has to work live, so build before you design slides.', steps: [
    s('2027-06-15', 'check', 'Check if registration is open', '2027 dates are not announced. The 2026 cycle was reported to close on 18 August.'),
    s('2027-07-10', 'target', 'Prototype works in front of someone who has not seen it'),
    s('2027-07-18', 'target', 'Register the team', 'Only after the provisional patent is filed.'),
    s('2027-08-01', 'target', 'Pitch deck and business model ready'),
    s('2027-12-05', 'check', 'Finals', 'Estimate. Replace once announced.') ] },
  { id: 'wro', name: 'WRO', color: '#3f7d20', start: '2027-01-02', why: 'The 2027 theme is The Future of Work, and the world final is in New Delhi.', steps: [
    s('2027-01-06', 'check', 'Find the WRO India entrance test date and register', 'The National Entrance Test is free, online and needs no robot. Date not confirmed.'),
    s('2027-03-20', 'target', 'Pick the category and lock the team'),
    s('2027-04-11', 'target', 'Read the full 2027 rules and write a build plan'),
    s('2027-06-30', 'target', 'Robot completes a full run'),
    s('2027-07-20', 'target', 'Ten clean runs in a row'),
    s('2027-08-10', 'check', 'Regionals', 'Estimate. Replace once announced.'),
    s('2027-09-20', 'check', 'Nationals', 'Estimate. Replace once announced.'),
    s('2027-11-04', 'official', 'World final begins in New Delhi', '4 to 6 November 2027.') ] },
  { id: 'praxis', name: 'Praxis', color: '#17616b', start: '2027-03-15', why: 'Decide what finished means, build only that, then launch.', steps: [
    s('2027-03-24', 'target', 'Write the list of what is missing'),
    s('2027-04-30', 'target', 'Cut the list to what launch really needs'),
    s('2027-06-20', 'target', 'Build and test everything on the short list'),
    s('2027-07-05', 'target', 'Launch properly and tell people'),
    s('2027-08-31', 'target', 'Collect feedback and fix the top three problems') ] },
  { id: 'rocket', name: 'Rocket', color: '#d1493f', start: '2027-05-15', why: 'A summer build. Best started once the exams are out of the way.', steps: [
    s('2027-05-22', 'target', 'Decide the motor from what is actually in stock'),
    s('2027-06-06', 'target', 'Final CAD: nose cone, avionics bay, body, fins'),
    s('2027-06-20', 'target', 'Print and assemble, weigh it, check balance and stability'),
    s('2027-06-27', 'target', 'Test the parachute release on the ground'),
    s('2027-07-11', 'target', 'Launch with an adult at an approved open field') ] },
  { id: 'novus', name: 'Novus', color: '#5b5fc7', start: '2027-03-15', why: 'Add the date and your role as soon as you know them.', steps: [
    s('2027-03-18', 'target', 'Write down the date, your role and what you must deliver'),
    s('2027-04-15', 'target', 'Break it into steps here') ] }
];
