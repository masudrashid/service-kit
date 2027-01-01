# Backups

A backup is a folder with the database (pages, settings, enquiries, admin users) and all photos. It does **not** contain
`.env`; keep a copy of that somewhere safe. Backups hold customers' names and phone numbers, so treat them as private.

## Make a backup
```
npm run backup                            the default site, carwash
npm run backup -- --site home-cleaning    another site
```
Add `--site <name>` to `npm run restore` in the same way.
It is safe while the site is running. Each backup is checked before it counts, and saved as `sites/<name>/backups/backup-<UTC time>/`.
The newest 14 are kept. Change this with `BACKUP_DIR` and `BACKUP_KEEP` in the site's `.env`.
If anything goes wrong it prints `BACKUP FAILED` and exits with an error code.

Don't copy a site's `data/` by hand while the site runs: recent changes can be missing from the copy.

## Restore
1. Stop the app.
2. `npm run restore` lists the backups. `npm run restore -- latest` restores the newest; use a name from the list, or the
   path of any backup folder, for another one.
3. Start the app, sign in and check the site.

The replaced data is moved to `sites/<name>/data/before-restore-<time>/`, not deleted. Remove it once you are happy. Everyone has to sign in
again, and admin passwords are the ones from the time of the backup.

## Every day, on the server
A backup on the same disk does not help if the server is lost, so copy it elsewhere too. Example for `crontab -e`, as the
user that runs the app (change the paths and bucket):
```
15 3 * * * cd /srv/servicekit && npm run backup -- --site carwash >> /var/log/servicekit-backup.log 2>&1 && aws s3 sync sites/carwash/backups/ s3://CLIENT-BACKUPS/shineworks/ >> /var/log/servicekit-backup.log 2>&1
```
- `npm` must be on cron's `PATH`, and the user must be able to write the log file.
- Keep the bucket private, turn on versioning, and add a lifecycle rule to delete old copies: `sync` never deletes them.
- Give the server permission to add files to that bucket only.

To restore from S3 on a new server: install the app, then
`aws s3 cp --recursive s3://CLIENT-BACKUPS/shineworks/backup-<time>/ restored/` and `npm run restore -- restored`.

## Rehearse it
Try a restore before the first client goes live and every few months after that. This does not touch the live site:
```
DATA_DIR=rehearsal npm run restore -- latest
DATA_DIR=rehearsal PORT=8001 npm start
```
In PowerShell, set the variables first: `$env:DATA_DIR='rehearsal'; $env:PORT='8001'`, and close that window afterwards.
Delete the `rehearsal` folder when you are done.
