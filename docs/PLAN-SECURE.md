# Plan: one tap on the mic, and a safer LAMP

> **2027-01-02:** step 1 (sign-ins, Sign out, the code) is built. The certificate was taken out and then built again the same day, for the MD's phone only and inside the app: HANDOFF.md says how it works now. What follows is the plan as it was written.

Written 2027-01-02 for Ben. **Step 1 and the microphone are built (v4.4.0).** Aim: the music director opens LAMP from its icon, taps the mic, allows it, and speaks. No warning, no second page.

## What the music director sees
1. Opens LAMP from the icon. It is the same icon and the same pages as now.
2. Taps the mic. The phone asks "Allow the microphone?". They press **Allow**.
3. LAMP listens at once to that first tap. After that: tap and speak, or hold and speak.

**One limit that LAMP cannot remove:** on an iPhone, an app on the Home Screen has to ask for the microphone again each time it is opened afresh (WebKit bug 327237). So it is one **Allow** per launch, not one for ever. LAMP keeps the microphone ready while the app stays open, so it is not asked for each command.

## How
A phone lends its microphone only to an address with a certificate it trusts. **Ben does not want deSEC at all (2027-01-02)**, so the Mac makes the certificate itself, and the music director's phone is told once to trust it. A signing certificate for apps does not help: it proves who made an app, not which address is LAMP.

1. LAMP makes a certificate for the Mac's own `.local` name.
2. On the music director's phone, once: open it from LAMP, install it, and switch on trust in Settings. LAMP shows each step.
3. From then on that phone uses the secure address. Everybody else's phone stays as it is.

**The risk, and how to keep it small:** a phone that trusts a certificate maker trusts everything it signs, so a stolen key could be used to imitate other websites to that phone. The idea is to make LAMP's one certificate, for about two years (the longest that iPhones accept), and then **throw the maker's key away at once**. Nothing is left on the Mac that could sign anything else. After two years, or with a new computer name, the phone is set up again.

- The `.local` name stays the same in every place, so a new Wi-Fi needs nothing. Some networks do not pass such names on: then the present address is used and the computer listens.
- No outside service, no internet, no cost. What we have today stays as the fallback.
- Without a line, the icon opens LAMP's own "Cannot find LAMP here" page, in place of the phone's error page.

## Security
### What is weak today
| | Found | Plan |
|---|---|---|
| 1 | **The Mac's firewall is off** | Ben switches it on (below) |
| 2 | Phones and Mac speak unencrypted: somebody on the same Wi-Fi could read a PIN. Matters more with strangers' networks | encrypted for the music director's phone; the others stay as they are |
| 3 | A PIN is kept on each phone and works until it is changed for everybody | **done:** each phone gets a pass of its own; the PIN itself is no longer kept |
| 4 | Nobody can see who is signed in, or send one phone out | **done:** a list in Settings: kind of phone, role, last seen, **Sign out** |
| 5 | Anyone on the Wi-Fi can read the chords and the service without a code | **done:** a switch, "Only people with the code"; the code carries an invitation |
| 6 | The present secure address shows the whole app behind a certificate nobody trusts | removed once the new one works |

Already in order: FileVault, System Integrity Protection and Gatekeeper are on; the library and the keys are readable by Ben's account only; no known faults in the packages (checked 2027-01-02).

### What the new parts must keep to
- The key of the certificate maker is thrown away as soon as LAMP's certificate is made. LAMP's own private key stays on the Mac, with its other keys, never in the library, a backup, Google Drive or GitHub.
- Nothing is opened to the internet: no router settings, no forwarding.
- Only the exact name and LAMP's own addresses are answered; others are refused.
- Passes are random, kept as fingerprints on the Mac, and end after 60 days without use. A new PIN ends all of them.
- The mic is open only for the music director and the worship leader, its sound is not kept, and the page shows when it listens.

### For Ben to do on the Mac
1. System Settings › Network › Firewall: on. Leave "Block all incoming connections" **off**, or no phone can connect. Allow LAMP when macOS asks.
2. Keep macOS up to date, and lock the screen when away from the desk.
3. Prefer your own router to a guest Wi-Fi.

## Steps
| | What | Needs Ben |
|---|---|---|
| 1 | Passes for each phone, the list with **Sign out**, "Only people with the code" | **done 2027-01-02** |
| 2 | The Mac makes the certificate; the page with the steps for the phone; a microphone test | **done 2027-01-02, works on Ben's iPhone** |
| 3 | The music director's page on the secure address without a warning, in the browser; the old way as fallback | **built 2027-01-02**, to be tried on his iPhone |
| 3b | The same in the app on the Home Screen; "Cannot find LAMP here" | the icon test |
| 4 | One-tap mic; the old secure address removed | no |
| 5 | Security tests, then a real iPhone, a Samsung, two different networks | his phones |

## The trial (step 2)
**Settings › Connections › Music Director › Start the microphone trial** shows a code; the iPhone's page has four steps and then a test, first in Safari, then from an icon of its own ("LAMP mic"). What decides the rest:
1. Does the test open without a warning? (the certificate)
2. Does the microphone hear in Safari, and **from the icon**? (the app)
3. Is the open line allowed? If so, the detour in `server/secure.js` (an event stream) is not needed there.
4. After closing the app and opening it again: does it only ask once more for the microphone?

If the icon refuses the microphone, steps 3 and 4 are not built, and the computer goes on listening.

**Result on Ben's iPhone (2027-01-02): all four ticks.** At first the page did not open, because the switch under Certificate Trust Settings was still off: installing a profile does not switch it on. Without it the iPhone refuses the certificate at once, and the page just seems to hang. Look there first. Not known yet: whether the test was also done from the icon.

## Not certain yet
- Whether the app on the Home Screen accepts the certificate and the microphone on Ben's iPhone: to be tried first, in step 2, before the rest is built.
- The `.local` name on Samsung and on guest networks.
- The steps on Android are different, and not every browser there accepts such a certificate.
