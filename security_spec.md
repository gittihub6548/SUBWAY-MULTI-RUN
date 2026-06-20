# Security Specification: Subway Multi-Run Firebase Fortress

This document outlines the strict data invariants, security assertions, and "Dirty Dozen" threat payloads designed to break model integrity, ensuring zero shadow writes.

## Data Invariants

1. **Identity Integrity**: `/users/{userId}` can only be created or updated by user `userId` where `request.auth.uid == userId`.
2. **Strict Fields matching**: Any document created or updated must match the specific data blueprint. Extra fields ("Ghost Fields") are strictly denied.
3. **Temporal Integrity**: All timestamp fields (`updatedAt`, `addedAt`) must match `request.time` exactly.
4. **Value Integrity**: High scores and coin values must be non-negative integers.
5. **PII and Profiles**: Username read access is public (for global leaderboard), but private settings (like friends list) must be only readable by the owner.

---

## The "Dirty Dozen" Threat Payloads

The following payloads represent rogue client intents designed to trigger vulnerability. All of these MUST be rejected with `PERMISSION_DENIED`.

### P1: Spoofed profile creation (Identity Theft)
Attempting to register a profile for a different UID.
```json
// POST /users/victim123
{
  "userId": "victim123",
  "username": "Attacker",
  "skin": "ninja",
  "highScore": 100,
  "coins": 50,
  "updatedAt": "request.time"
}
```
*Expected Result: DENY.*

### P2: Injecting shadow variable (Ghost Fields)
Attempting to create a profile with a malicious privilege field.
```json
// POST /users/attackerUid
{
  "userId": "attackerUid",
  "username": "ZeroCool",
  "skin": "hacker",
  "highScore": 0,
  "coins": 0,
  "isAdmin": true,
  "updatedAt": "request.time"
}
```
*Expected Result: DENY.*

### P3: Self-Assigned extreme Score (Value Poisoning)
Attempting to write an insanely large high score manually.
```json
// PATCH /users/attackerUid
{
  "highScore": 999999999,
  "updatedAt": "request.time"
}
```
*Expected Result: DENY.*

### P4: Rogue Friend Manipulation
Attempting to insert a friend entry in another user's subcollection.
```json
// POST /users/victimUid/friends/someFriendId
{
  "userId": "victimUid",
  "friendId": "someFriendId",
  "username": "Attacker Friend",
  "addedAt": "request.time"
}
```
*Expected Result: DENY.*

### P5: Client-Sent Future Timestamp
Inputting a static falsified future timestamp to freeze client states.
```json
// POST /users/attackerUid
{
  "userId": "attackerUid",
  "username": "SurferX",
  "skin": "robo",
  "highScore": 10,
  "coins": 5,
  "updatedAt": "2100-01-01T00:00:00Z"
}
```
*Expected Result: DENY.*

### P6: Negative coins or score
Inputting negative values.
```json
// PATCH /users/attackerUid
{
  "coins": -500,
  "updatedAt": "request.time"
}
```
*Expected Result: DENY.*

### P7: Poisoned ID (Junk document ID)
Using a 1.5KB string as the friend document name.
```json
// POST /users/attackerUid/friends/junk_id_poisoning_000000000000000000000000[truncated 1000 chars]
```
*Expected Result: DENY.*

### P8: Modifying subcollection owner elements
Writing friendId as victim but stating userId as attacker in child schema.
```json
// POST /users/attackerUid/friends/victimUid
{
  "userId": "victimUid",
  "friendId": "victimUid",
  "username": "Target",
  "addedAt": "request.time"
}
```
*Expected Result: DENY.*

### P9: Modifying immutable userId after creation
Trying to re-assign user root account ownership.
```json
// PATCH /users/attackerUid
{
  "userId": "hackerUid",
  "updatedAt": "request.time"
}
```
*Expected Result: DENY.*

### P10: List all friends of a victim
A different authenticated user trying to read user B's friends subcollection.
```json
// GET /users/victimUid/friends
```
*Expected Result: DENY.*

### P11: Friend update to edit friend nickname illegally
Attempting to modify and write another friend's details.
```json
// PATCH /users/attackerUid/friends/friendUid
{
  "username": "HackedName"
}
```
*Expected Result: DENY.*

### P12: Spoofed unverified email
Trying to act as a system-privileged user when `email_verified` is false.
```json
// Writing critical database records using unverified signup.
```
*Expected Result: DENY.*

---

## Test Verification Suite blueprint

We verify these invariants using the target `firestore.rules` ruleset below.
