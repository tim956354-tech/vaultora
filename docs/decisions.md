# Engineering decisions

Random object keys prevent filename collisions. The API checks membership before reading private bytes. Restore creates a new pointer to the immutable original. Links contain random tokens whose hashes expire. Folder moves serialize on the workspace row.

Use a single origin to avoid cross-site cookie configuration. Mutations require a custom header and reject unexpected origins. No third-party CORS permissions are issued. Session tokens are random and only their digests are persisted. HTTPS enables Secure cookies. Password hashing uses Node Argon2id, 32 MiB, three passes and a per-password salt.

Local uploads support JPG, PNG, WebP, PDF, TXT, WAV, MP3 and MP4 up to 16 MiB. MIME and signature checks do not replace malware scanning. Usage sums version sizes including restored references. File previews buffer whole objects. Sharing grants access to the latest version. Membership is workspace-wide. Demo email invitations are in-app only.
