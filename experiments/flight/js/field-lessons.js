const guide = 'https://travispence.github.io/taller-del-paramo/lab/learn.html';

export const fieldLessons = {
  puya: 'puya-to-game',
  streams: 'streams-to-game',
  boulders: 'boulders-to-game',
  fungi: 'fungi-to-game',
  wetland: 'wetlands-to-game',
  shore: 'shore-habitat-to-game',
  woodland: 'colonization',
};

export function setLessonLink(link, lesson) {
  if (lesson) link.href = `${guide}#${lesson}`;
  else link.removeAttribute('href');
  link.hidden = !lesson;
}
