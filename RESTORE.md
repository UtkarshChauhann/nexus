# Safe local restore (V1)

Restore is deliberately manual. There is no automatic `db:restore` command.
Restoring **replaces all current study records and settings** with the selected
snapshot. Do not restore unless you explicitly want that replacement.

1. Use a standalone backup produced by `npm run db:backup` from this NEXUS version.
   Keep its original file untouched. Backups contain personal records and local
   extension pairing material: keep them private. Older-version files must be
   upgraded on a disposable copy first; never bypass verification.
2. In the project directory, validate the selected file:

   ```powershell
   npm run db:verify -- --file "C:\full\path\to\backups\nexus-TIMESTAMP.db"
   ```

   Stop if verification fails. This checks SQLite integrity, foreign keys, current
   NEXUS tables and unfinished migrations. It does not certify untrusted files or
   compare every schema column. Only restore your own known backups from this
   checkout/version.
3. **Stop every NEXUS dev/production server with Ctrl+C**, including other terminal
   windows, and close SQLite viewers/editors and any other process using this
   database. Close NEXUS browser tabs to prevent accidental writes after restart.
   Confirm to yourself: “RESTORE — replace current data; all database users stopped.”
   If you cannot establish exclusive access, do not proceed.
4. Run `npm run db:backup` now to create a verified **pre-restore backup** of the
   current configured database. Record its printed absolute path. This command
   exits and closes its connection; keep servers stopped throughout the rest.
5. Identify the actual active file from `DATABASE_URL` in your environment or
   `.env`. Relative `file:` paths are relative to the project root (normally
   `prisma\nexus.db`). Do not assume the default if you configured another path.
   Copy the selected standalone backup to a **new, unused staging filename** in
   that active file's directory, such as `nexus-restore-STAMP.db`. Verify the staged
   file with `npm run db:verify -- --file "C:\absolute\staging-path.db"`.
   Do not overwrite any file during this step.
6. Create an empty timestamped rollback folder outside the active database
   directory, for example `backups\before-restore-STAMP\`. Using File Explorer,
   move the **original active database and every existing same-name sidecar**
   (`nexus.db-wal`, `nexus.db-shm`, `nexus.db-journal`) together into that folder,
   preserving their exact filenames. Use your configured basename. Do not delete
   sidecars or mix them with the replacement. They can contain committed records
   after a crash. If any file is locked or a move fails, stop and put all moved
   originals back; do not proceed with a partial move.
7. Rename the verified staging file to the original active filename (same
   directory/volume, with no destination file present). This makes the replacement
   a local rename, not an in-place copy over a database. Verify it again:

   ```powershell
   npm run db:verify -- --file "C:\absolute\active-database.db"
   ```

   If anything fails, keep NEXUS stopped, move the replacement and any sidecars to
   a separate failed-restore folder, and move **all original files** from step 6
   back together. Verify the original. Do not delete either snapshot.
8. Only after successful verification, start NEXUS and inspect Today, history,
   reviews and settings. A restored open Focus session uses existing safe recovery
   semantics; acknowledged work is retained and uncertain time is not invented.
   Retain the original rollback set and pre-restore backup until satisfied.

Never replace a live SQLite database. Never copy just its main file while it is
open, or reuse stale WAL/SHM files with a different database. `db:backup` uses
SQLite's online backup API and produces a verified standalone snapshot; it does
not rely on unsafe copying of a live database.
