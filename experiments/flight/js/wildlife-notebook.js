import { chooseNotebookPhoto, listNotebookPages, listPhotos, saveNotebookNote } from './photo-storage.js';

import { notebookPlant } from '../botanical/plants.js';

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const $ = id => document.getElementById(id);
function location(shot) {
  // Keep existing notebook entries and their stored provenance intact.
  const source = shot.origin === 'Wildlife Lab' ? 'Placed' : shot.origin;
  return [source !== 'Field' && source, shot.place].filter(Boolean).join(' · ');
}

export function makeWildlifeNotebook() {
  const dialog = $('wildlife-notebook'), picker = $('notebook-species'), choices = $('notebook-choices');
  const note = $('notebook-note'), status = $('notebook-status'), keep = $('notebook-keep');
  let pages = [], photos = [], page, preview, version = 0, noteWrites = Promise.resolve();
  const urls = [];
  let printUrl;
  function clearImages() {
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
    if (printUrl) URL.revokeObjectURL(printUrl);
    printUrl = null;
    $('notebook-image').removeAttribute('src');
    choices.replaceChildren();
  }
  function showPrint(shot) {
    preview = shot;
    if (printUrl) URL.revokeObjectURL(printUrl);
    printUrl = URL.createObjectURL(shot.blob);
    const image = $('notebook-image');
    image.src = printUrl; image.alt = page.name + ' · ' + location(shot);
    $('notebook-caption').textContent = [location(shot), shot.activity, shot.habitat, date.format(shot.takenAt)].filter(Boolean).join(' · ');
    keep.hidden = shot.id === page.featured.id;
    $('notebook-choice-state').textContent = keep.hidden ? 'Notebook photograph' : 'Preview';
    for (const button of choices.children) button.setAttribute('aria-pressed', String(Number(button.dataset.photo) === shot.id));
  }
  function showPage(id) {
    clearImages();
    page = pages.find(p => p.id === id) || pages[0];
    if (!page) return;
    picker.value = page.id;
    $('notebook-name').textContent = page.name;
    $('notebook-latin').textContent = page.latin || '';
    const plant = notebookPlant(page.id);
    $('notebook-field-mark').hidden = !plant;
    $('notebook-mark').textContent = plant?.mark || '';
    $('notebook-first').textContent = 'First recorded · ' + location(page.first) + ' · ' + date.format(page.first.takenAt);
    note.value = page.note;
    const shots = [page.featured];
    for (const photo of photos) {
      const subject = photo.subjects?.find(s => s.speciesId === page.id);
      if (subject && photo.id !== page.featured.id) shots.push({ ...photo, ...subject });
    }
    $('notebook-alternatives').hidden = shots.length < 2;
    for (const [index, shot] of shots.entries()) {
      const button = document.createElement('button'), image = document.createElement('img');
      button.type = 'button'; button.dataset.photo = shot.id;
      const url = URL.createObjectURL(shot.thumbnail); urls.push(url);
      image.src = url; image.alt = '';
      const label = index === 0 ? 'Kept photo' : 'Photo ' + (index + 1);
      button.setAttribute('aria-label', label + ' · ' + date.format(shot.takenAt));
      button.append(image, label);
      button.addEventListener('click', () => { status.textContent = ''; showPrint(shot); });
      choices.append(button);
    }
    showPrint(page.featured);
  }
  async function load(preferred) {
    const request = ++version;
    try {
      await noteWrites;
      const [entries, gallery] = await Promise.all([listNotebookPages(), listPhotos()]);
      if (!dialog.open || request !== version) return;
      pages = entries.sort((a,b) => a.name.localeCompare(b.name)); photos = gallery;
      picker.replaceChildren();
      for (const [label, isPlant] of [['Animals', false], ['Plants', true]]) {
        const group = document.createElement('optgroup');
        group.label = label;
        for (const entry of pages) {
          if (Boolean(notebookPlant(entry.id)) === isPlant) group.append(new Option(entry.name, entry.id));
        }
        if (group.childElementCount) picker.append(group);
      }
      $('notebook-index').hidden = pages.length < 2;
      $('notebook-entry').hidden = !pages.length;
      status.textContent = pages.length ? '' : 'Photograph a plant or animal you can recognize in the viewfinder. Your first observation opens a page here.';
      const latest = gallery.find(photo => photo.subjects?.length);
      showPage(preferred || latest?.subjects[0].speciesId);
    } catch {
      if (dialog.open && version === request) status.textContent = 'Notebook storage is unavailable. Reopen it to try again.';
    }
  }
  picker.addEventListener('change', () => { status.textContent = ''; showPage(picker.value); });
  note.addEventListener('input', () => {
    const entry = page, value = note.value;
    entry.note = value;
    status.textContent = 'Saving note…';
    // Queue writes so closing the notebook or selecting another page cannot
    // put an older keystroke after a newer one.
    noteWrites = noteWrites.then(() => saveNotebookNote(entry.id, value)).then(() => {
      if (dialog.open && page === entry && note.value === value) status.textContent = 'Note saved.';
    }).catch(() => {
      if (dialog.open && page === entry) status.textContent = 'Could not save this note. Check browser storage and edit to try again.';
    });
  });
  keep.addEventListener('click', async () => {
    const entry = page, shot = preview;
    keep.disabled = true;
    try {
      await chooseNotebookPhoto(entry.id, shot.id);
      entry.featured = shot;
      if (dialog.open && page === entry) {
        showPage(entry.id); status.textContent = 'Notebook photograph updated.';
        $('notebook-choices').querySelector('button')?.focus();
      }
    } catch {
      if (dialog.open && page === entry) status.textContent = 'Could not keep this photo. Reopen the notebook to refresh available photos.';
    } finally { keep.disabled = false; }
  });
  dialog.addEventListener('close', () => { version++; clearImages(); pages = []; photos = []; page = preview = null; });
  return { open(preferred) {
    if (dialog.open) return;
    $('notebook-index').hidden = $('notebook-entry').hidden = true;
    status.textContent = 'Opening notebook…';
    dialog.showModal();
    void load(preferred);
  }};
}
