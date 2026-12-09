# Local development

Start a local web server:

```sh
python3 -m http.server 8080
```

Open http://localhost:8080. The browser loads `data/words.json` if present, or a tiny **synthetic UI fixture** from `data/sample.json` otherwise.

## Install a Wortkern export

On a machine with Wortkern v0.4 export files:

```sh
python3 scripts/prepare-data.py /path/to/wortkern/build/exports/wortgefuehl-0.4.0
```

This creates `data/words.json` locally. **Do not commit the generated dictionary.** It is excluded by .gitignore. Avoid copying the massive Wortkern SQLite databases. The app uses locally bundled JSON and makes no live requests to Wortkern.

To run conversion tests:

```sh
python3 -m unittest discover -s tests -v
```

## Prototype boundaries

The app offers Wortjagd, Hör genau, Buchstabensalat, Lückenwort and Buchstabenwerk. Scores persist in localStorage. Individual in-progress rounds do not. Dictation uses browser speech synthesis (`de-DE`), whose pronunciation and availability depend on installed voices and browser permissions. The app offers a spoken replay button and an error message when speech fails. Some browsers may obtain voice data from their speech provider.

Game comparisons ignore capitalization while retaining umlauts and ß. Wortkern's exported accepted words contain a broad set of potential guesses; they have **not** been fully verified as common or correct. In Buchstabenwerk a word is accepted if it is in the accepted-guess dictionary and can be formed with the provided letters.

The prototype is not yet a production application. Test puzzle difficulty, accessibility and word quality before release. Validate license and redistribution obligations for ENZ, Spielwörter, Wiktionary, Google Books and Leipzig corpus data before publishing real generated dictionaries. No runtime API or third-party tracking is involved.
