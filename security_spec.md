# Security Specification — Solstice Bonds Cross-Device Sync

## Data Invariants
1. Personal sync states live at `/users/{userId}/wallpaperSync/{syncId}` and are strictly private to the verified owner (`request.auth.uid == userId`).
2. Shared presets live at `/sharedPresets/{shareId}` and support single-document `get` by exact share code (6–32 alphanumeric/dash/underscore chars). Bulk `list` queries are forbidden to prevent scraping.
3. No PII (`email`, `phone`, `address`) is stored in either collection.
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. All numeric wallpaper sliders (`animationSpeed`, `snowSpeed`, `glowIntensity`, `mandalaDrift`, `soulsCount`, `storySeconds`) and enums (`moodId`, `scapeId`) are range- and enum-validated inside reusable `isValidWallpaperSync` / `isValidSharedPreset` helpers on both `create` and `update`.
6. The `chapters` array is strictly bounded (`size() <= 12`).

## The Dirty Dozen Adversarial Payloads
1. **Unauthenticated Write**: Creating `/users/u1/wallpaperSync/current` with `auth == null` -> DENIED.
2. **Cross-User Read/Write**: User `u2` attempting `get`/`update`/`delete` on `/users/u1/wallpaperSync/current` -> DENIED.
3. **Unverified Email Write**: Authenticated user with `email_verified == false` attempting `create` -> DENIED.
4. **Owner Spoofing**: User `u1` creating `/sharedPresets/CODE1234` with `ownerId: "u2"` -> DENIED.
5. **Shadow Ghost Field**: Payload adding `isAdmin: true` or `extraField: "hack"` -> DENIED by `hasOnly(...)`.
6. **Immutable Field Hijack**: Update changing `ownerId` or `createdAt` -> DENIED by `affectedKeys().hasOnly(...)` and equality checks.
7. **Forged Timestamp**: Create/update passing a client timestamp instead of `request.time` -> DENIED.
8. **Out-of-Range Speed**: `animationSpeed: 999` or `snowSpeed: -4` -> DENIED.
9. **Invalid Mood/Scape Enum**: `moodId: "unknown-mood"` -> DENIED.
10. **Unbounded Chapters Array**: `chapters` list with 13+ items -> DENIED.
11. **Path ID Poisoning**: Document ID containing spaces, slashes, or > 128 chars -> DENIED by `isValidId()`.
12. **Shared Preset Scraping**: `list` query against `/sharedPresets` -> DENIED (`allow list: if false;`).
