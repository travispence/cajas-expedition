import { PRACTICE_SITES } from '../js/practice-sites.js';

const settings = document.querySelector('#settings');
const choices = [...settings.querySelectorAll('select')];
const links = [];

for (const { id, group, label, description } of PRACTICE_SITES) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  const text = document.createElement('span');
  const title = document.createElement('strong');
  const detail = document.createElement('span');
  const arrow = document.createElement('span');

  title.className = 'site-name';
  title.id = `site-${id}`;
  title.textContent = label;
  detail.className = 'site-description';
  detail.id = `description-${id}`;
  detail.textContent = description;
  text.append(title, detail);
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';
  link.className = 'launch';
  link.setAttribute('aria-labelledby', title.id);
  link.setAttribute('aria-describedby', detail.id);
  link.append(text, arrow);
  item.append(link);
  document.getElementById(`${group}-sites`).append(item);
  links.push({ id, link });
}

function updateLinks() {
  for (const { id, link } of links) {
    const query = new URLSearchParams({ practice: id });
    for (const choice of choices) if (choice.value) query.set(choice.name, choice.value);
    link.href = `../?${query}`;
  }
}

settings.addEventListener('change', updateLinks);
window.addEventListener('pageshow', updateLinks);
updateLinks();
