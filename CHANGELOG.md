# Changelog

## [1.1.0] - Unreleased

- Add explicit checkboxes for custom opt-out values so organizers can identify unfamiliar stop labels.
- Clarify opt-out, results, error, and empty-list messages across desktop and phone layouts.
- Improve mobile review labels, privacy-state messaging, and local help affordances.
- Optional Action Network opt-out check: when `VITE_OPTOUT_API_URL` is set, block people who opted out in Action Network. Only hashed opt-outs are downloaded; lists never leave the browser.
- Results say how fresh the Action Network opt-outs are, and fall back to the file alone if the server can't be reached.
- Results show where each person opted out: Action Network, this file, or both.
- New "Download for Solidarity Tech" button: the ready list with First Name, Last Name, Phone Number and Email columns.
- When Action Network opt-outs are out of date, staff can request a sync from the page.
- When they can't be checked (failed sync, over 72 hours old, or server down), the ready downloads wait until staff type CONTINUE.

## [1.0.0] - Unreleased

- Check contact CSVs locally and separate ready, review, and opted-out people.
- Require a deliberate opt-out column choice or confirmation when no likely column is found.
- Process files in a Web Worker, with file-size and row-count limits and a cancel option for longer checks.
- Add browser, fixture, property, accessibility, privacy, and download regression tests.
