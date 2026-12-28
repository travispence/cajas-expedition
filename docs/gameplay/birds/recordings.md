# Listening to the birds of Cajas

The [ETAPA inventory](../ETAPA-BIRD-PLAN.csv) gives each bird a stable checklist number. The [new recording catalog](../../../experiments/flight/data/audio/avifauna/catalog.json) adds 223 short excerpts for 135 of those birds. The [original sound bank](../../../experiments/flight/data/audio/manifest.json) covers the other ten with 107 clips. The two banks together give every one of the 145 notebook subjects a recording.

## Places to listen

On a walk, the journal saves the first clear call started by a nearby resident and the bird's simulated location. Its **Heard only** page plays the matching clip and shows the waveform, recordist, source and license. A photograph replaces that sketch with a color plate. The first recording remains selected and marked **Heard** alongside the other clips. The first call location and time appear under the entry. The hearing check uses game audio levels and playback state. The game never listens to a microphone.

* **Laguna Llaviucu** · Listen for the low, springy notes of an Andean Duck [recorded by Gabriel Leite](https://xeno-canto.org/949141). In the forest, compare the [mountain toucan’s repeated calls](https://xeno-canto.org/275725) and the [Crimson-mantled Woodpecker’s trill](https://xeno-canto.org/275878), both recorded there by Jonas Nilsson.
* **Open páramo** · Listen for the difference between [Jonas Nilsson’s Stout-billed Cinclodes from the Cajas Plateau](https://xeno-canto.org/275869) and [Juan Freile’s Tawny Antpitta from Fasañán, Azuay](https://xeno-canto.org/1190422). The antpitta’s separate [Carchi call](https://commons.wikimedia.org/wiki/File:Grallaria_quitensis_-_Tawny_Antpitta_XC248347.mp3) and [song](https://commons.wikimedia.org/wiki/File:Grallaria_quitensis_-_Tawny_Antpitta_XC248348.mp3) are by Niels Krabbe.
* **High woodland** · [Paul Molina Abril’s recording of a dacnis](https://xeno-canto.org/441232) comes from Cajas. The source identifies the local form as *Xenodacnis parina petersi*. The notebook uses *Xenodacnis petersi*. The catalog preserves the source’s name.

The new bank draws from 145 source recordings. Of these, 143 come from Ecuador. The locality text mentions Azuay on 72 and Cajas on 21. The groups overlap. Recording locations are independent of modeled perches and do not establish the distribution of a species. Calls follow simulated encounter timing. An original field tape can also carry wind, water and distant animals.

## Two notebook references

Two excerpts play only in the notebook. The [Andean Condor recording](https://xeno-canto.org/586591) by Fernando Castro features a captive female at a biopark in Tocancipá, Colombia. The source gives no behavioral classification. The [Turkey Vulture recording](https://xeno-canto.org/904279) by Brian Henderson captures a quiet hiss from a perched bird in Pennsylvania, USA. Both recordings use [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The simulation keeps these birds quiet in free flight.

## Credits and permissions

The [catalog](../../../experiments/flight/data/audio/avifauna/catalog.json) is the source ledger for this expansion. Each clip points to a credit by its XC number. Each credit gives the recordist, taxon, sound type, locality, recording page, original audio URL, SHA-256 digest, processing details and exact license. Each edited clip retains the same license as its source.

| Source license | Recordings |
| --- | ---: |
| [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 34 |
| [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | 93 |
| [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) | 18 |

This selection is for personal, noncommercial use. Keep the creator, attribution link, edit notice and license with every reused clip. Observe the NonCommercial and ShareAlike conditions where applicable. No new excerpt depends on a fair-use claim or an ND license. Older sound assets have their own [source notes](../../../experiments/flight/DATA-SOURCES.md).

## Editing and verification

Candidates came from [xeno-canto](https://xeno-canto.org/) and the four Creative Commons recordings on Wikimedia Commons identified in the [expansion plan](../ETAPA-BIRDS.md). Selection favored Ecuadorian recordings, the right regional population, a distinct foreground sound and clean separation from other species. A loud event can be a splash or another bird. Listening informed the cuts, including isolating the duck’s notes from water noise. Several Yunga-Totorillas recordings share part of a field tape. Separate material from Loja and Zamora was used for the Red-crested Cotinga and Equatorial Antpitta to avoid assigning the same high trill to three species.

The [builder](../../../experiments/flight/tools/avifauna-audio/build.py) averages channels, resamples to 32 kHz, filters rumble and hiss, applies the selected time windows, fades each end and limits peak and sustained levels before MP3 encoding. It preserves the tempo and pitch of the source. Playback may vary with simulation speed. Time offsets in the catalog refer to the decoded original in seconds.

From the repository root, the first two checks require Node. The third requires Python 3.9 or later, NumPy, SciPy and soundfile 0.13 or later with MP3 support.

```sh
node --test experiments/flight/tools/avifauna-audio/recordings.test.mjs
node experiments/flight/validate-audio.mjs
python3 experiments/flight/tools/avifauna-audio/build.py
```

For an offline rebuild, save each original from the catalog’s credit URL under its XC number with an `.mp3` extension, such as `XC949141.mp3`. Choose an empty output folder to compare files before replacing the live bank. The builder rejects changed original checksums. Review the new recording, license and time windows before updating any digest.

```sh
python3 experiments/flight/tools/avifauna-audio/build.py --originals /path/to/originals --output /path/to/rebuilt
```
