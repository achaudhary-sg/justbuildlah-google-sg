# VidiPulse Security Specification (Phase 0)

## Data Invariants
1. A `VideoProject` in `/videos/{videoId}` always belongs to a verified `ownerId` (`request.auth.uid`) and cannot have its `ownerId` or `createdAt` modified after creation.
2. A `VideoReaction` in `/videos/{videoId}/reactions/{reactionId}` cannot exist without an existing parent `VideoProject` at `/videos/{videoId}`, and `reaction.videoId` must equal `{videoId}`.
3. A `ReactionAnalysis` in `/videos/{videoId}/analyses/{analysisId}` can only be created or updated by the owner of the parent `/videos/{videoId}` document.
4. A `WatchedYouTubeVideo` in `/watchedYoutubeVideos/{ytVideoId}` must have a valid 11-character YouTube ID, an `addedByUid` matching `request.auth.uid`, and cannot change `addedByUid` or `createdAt` on update.
5. Unauthenticated users can only read documents explicitly marked `visibility == 'public'` (or `isPublic == true`); private videos and reactions are strictly isolated to their owner.

## Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Video Create**: `ownerId: "victim_uid"` while signed in as `attacker_uid` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Extra unexpected key `isAdmin: true` on `/videos/{id}` -> `PERMISSION_DENIED` (`hasOnly` check).
3. **Orphaned Reaction**: Creating `/videos/nonexistent_id/reactions/r1` -> `PERMISSION_DENIED` (`exists()` parent gate).
4. **Mismatched Parent ID**: Creating reaction under `/videos/v1/reactions/r1` with `videoId: "v2"` -> `PERMISSION_DENIED`.
5. **Unverified Email Write**: Signed in with `email_verified: false` attempting `create` -> `PERMISSION_DENIED`.
6. **Timestamp Spoofing**: Sending client-forged `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
7. **Immutable Field Tampering**: Updating `ownerId` or `createdAt` on an existing video -> `PERMISSION_DENIED`.
8. **Path ID Poisoning**: Document ID > 128 chars or containing invalid characters (`../evil`) -> `PERMISSION_DENIED`.
9. **String Overflow (Denial of Wallet)**: `prompt` > 2000 chars or `text` > 1200 chars -> `PERMISSION_DENIED`.
10. **Unauthorized Reaction Hijack**: Non-owner attempting to overwrite `aiReply` on another user's private video reaction -> `PERMISSION_DENIED`.
11. **Like Count Jump Attack**: Non-owner updating `likes` by `+999` instead of `+1` -> `PERMISSION_DENIED`.
12. **Blanket List Query on Private Videos**: Listing `/videos` without `visibility == 'public'` or `ownerId == uid` constraint -> `PERMISSION_DENIED`.
