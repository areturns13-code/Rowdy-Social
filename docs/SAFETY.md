# Rowdy Social — Kids Safety + Parental Controls

Kids Safe and Adult are separate modes with separate feeds, profiles and
data. Adult posts never appear in Kids Safe.

## Kids Safe rules (built in, tested)

1. **Private by default** — a kids profile cannot be made public in Kids Safe.
2. **No DM with strangers** — messages only to contacts a parent approves
   by name in Kids + Parents. Enforced in the website, the app, and the
   backend API (`POST /api/messages` returns 403 for unapproved contacts).
3. **Follow only parent-approved people** (403 from the API otherwise).
4. **No outside links** in kids posts.
5. **Word filter** on kids posts, comments, stories, reels and messages
   (small built-in list — a launch needs a real moderation service).
6. **Parent PIN** required to leave Kids Safe or change controls.
   The PIN is stored hashed on the device; it is a local gate, not
   account security.
7. **Comments on/off** and a **screen-time limit** set by a parent.

## Before any public launch (required, not done yet)

- Real parent accounts + verified age checks for both modes.
- Human moderation, report/block flows, and a safety contact process.
- A real database + sign-in; device-local storage is not an account system.
- Privacy policy + terms reviewed for children's privacy law (e.g. COPPA).
- Hosted uploads with scanning; never let kids upload public video
  without review.

Sample content is labelled SAMPLE and is not real users. There are no
fake followers or fake engagement anywhere in Rowdy Social.
