# Portfolio and APK hub

## Put it online
1. Create a public repo named `shakilbhai.github.io` (your GitHub username must be `shakilbhai`).
2. Upload everything in this folder to the root of the repo.
3. The site appears at https://shakilbhai.github.io

## Update content
Edit `data.json` in the repo, or use the hidden admin panel after setting up Firebase (below).

## Inquiry form
Put your address in `email` inside `data.json`. Inquiries are sent through FormSubmit (formsubmit.co).
The first submission from your live site sends you an activation email: click its link once.
The address is visible in the site files. FormSubmit can give you a random alias to use instead after activation.
Contacts (`email`, `facebook`, `instagram`, `telegram`, `phone`, `whatsapp`) and `projectCount` are in `data.json` or the admin panel. Only filled contacts are shown.

## APKs
In the app's repo: Releases > Draft a new release > attach the APK > Publish. Copy the APK's link into the app's download field.
Checksum: `sha256sum app.apk`. Use a release-signed APK, and never commit your keystore.

## Admin panel (Firebase)
Tap **Shakil Siddique** (hero or footer) 5 times quickly to open sign-in. The hidden trigger is not security:
GitHub Pages is static, so protection comes from Firebase Auth and the Firestore/Storage rules.
1. Create a Firebase project, add a Web app, paste its config into `config.js` and set `allowedEmail`.
2. Authentication > Sign-in method: enable Google and Email/Password.
3. Authentication > Settings > Authorized domains: add `shakilbhai.github.io`.
4. Put your Gmail (lowercase) in `firestore.rules` and `storage.rules`, then publish both in the console.
5. Sign in with Google. Edit, then press **Publish to Firebase** so visitors see the change.
   Before publishing, changes are saved only in your browser.
Cloud Storage needs the Blaze plan. Without it, leave `storageBucket` empty.

## To fill in before sharing
Photo, contact links, app versions/sizes/APK links, the Roadmate description, the Axion Tourism details.

. 
