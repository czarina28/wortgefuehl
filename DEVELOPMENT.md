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

The prototype is not yet a production application. Test puzzle difficulty, accessibility and word quality before release. Validate license and redistribution obligations for ENZ, Spielwörter, Wiktionary, Google Books and Leipzig corpus data before publishing real generated dictionaries. The optional error reporting endpoint stores only submitted exercise reports on the server; no third-party tracking is involved.

## Fehler melden (production VPS)

The mobile report form POSTs a small JSON payload to `/wortgefuehl/report.php`. It includes the game, actual puzzle, intended solution, last and current input, feedback, category and optional comment. No account, browser fingerprint or IP address is written to the report file. Standard server access logs are separate.

Prepare private storage (safe to run again; existing reports are preserved):

```sh
sudo install -d -o root -g www-data -m 0750 /var/lib/wortgefuehl
sudo touch /var/lib/wortgefuehl/reports.jsonl
sudo chown root:www-data /var/lib/wortgefuehl/reports.jsonl
sudo chmod 0660 /var/lib/wortgefuehl/reports.jsonl
```

Add the following exact-match location inside the HTTPS server block in
`/etc/nginx/sites-available/derdiedasdie` (leave the existing PHP restrictions in place):

```nginx
location = /wortgefuehl/report.php {
    client_max_body_size 8k;
    include snippets/fastcgi-php.conf;
    fastcgi_pass unix:/run/php/php8.3-fpm.sock;
}
```

Deploy all runtime files from the repository:

```sh
cd ~/wortgefuehl
git pull --ff-only origin main
php -l report.php
sudo cp index.html styles.css app.js speech.js report.js report.php /var/www/derdiedasdie/wortgefuehl/
sudo nginx -t && sudo systemctl reload nginx
```

Open a game, submit a test report, and check that the confirmation appears. The endpoint only accepts POST requests, validates and limits input, and uses an exclusive file lock for append-only storage; there is no public report-reading endpoint. Review reports over SSH:

```sh
sudo tail -n 10 /var/lib/wortgefuehl/reports.jsonl | python3 -m json.tool --json-lines
```

The endpoint allows up to 60 stored reports per minute globally and a 10 MiB report file; archive reports privately before reaching the cap. The file is outside the document root. Do not copy it into the repository or website. The static Python development server cannot execute PHP, so end-to-end reporting needs PHP-FPM (or PHP's local server with the private storage prepared).

Run JavaScript tests with `node --test tests/test_*.mjs`.
