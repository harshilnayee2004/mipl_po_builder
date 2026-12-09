# Backup and Restore

The scripts back up the Compose PostgreSQL database as a timestamped custom-format `pg_dump` file and copy the server uploads directory. They require the Compose services to be running and use the credentials supplied privately through the root `.env` file.

## Create a backup

Choose a destination on a separate machine or mounted off-server storage, then run one of:

```powershell
.\scripts\backup.ps1 -Destination "Z:\po-builder-backups"
```

```bash
./scripts/backup.sh /mnt/off-server/po-builder-backups
```

Each run creates `database-YYYYMMDD-HHMMSS.dump` and a matching `uploads-YYYYMMDD-HHMMSS` directory. Keep the database file and uploads directory together. Restrict access because uploads and database backups may contain business and personal data.

## Restore a backup

Restore overwrites database objects and the uploads folder. Verify the selected backup and target first. The restore scripts refuse to run unless the explicit confirmation flag is present:

```powershell
.\scripts\restore.ps1 -BackupDirectory "Z:\po-builder-backups" -ConfirmRestore
```

```bash
./scripts/restore.sh --confirm /mnt/off-server/po-builder-backups
```

The scripts select the newest matching database dump and its timestamp-matched uploads directory, stage both, stop the API, restore the data, and leave the API stopped. Check the restored data, then restart the API with `docker compose up -d server`.

## Backup schedule and restore checks

- Take a backup at least daily while the system is in active use, and before migrations or significant configuration changes.
- Copy backups off the application server promptly. Keep at least one additional protected copy and apply your organization's retention policy.
- Once a month, restore the newest backup into a separate test environment, verify representative records and uploaded files, and record the result. Never test a restore against the live production database.
- Ensure the backup destination has enough free space and that both the `.dump` file and matching uploads directory completed before relying on the backup.
