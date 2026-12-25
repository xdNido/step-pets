# Pixel step pets: setup

You need `index.html` (the game) and `setup.sql` (the account database). Everything here is free and done in a browser. Menu names can change slightly over time.

## 1. Put the game online (GitHub Pages)

1. Create an account at github.com and make a new **public** repository, for example `step-pets`.
2. Choose **Add file > Upload files** and upload `index.html`.
3. Go to **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a few minutes the game is at `https://xdnido.github.io/step-pets/`.

It runs in test mode until step 2 is done.

## 2. Turn on accounts (Supabase)

1. Create an account at supabase.com and make a new project. Pick a European region.
2. Open **SQL Editor**, paste all of `setup.sql` and press **Run**. Do this before anyone signs up.
3. In the **Authentication** settings for the **Email** provider, turn **Confirm email** off. Supabase's built-in email service is only meant for testing, so confirmation emails would not reach your friends.
4. Under **Authentication > URL Configuration**, set **Site URL** to your game's address.
5. In the project's API settings, copy the **Project URL** and the **publishable key**.
6. On GitHub, open `index.html`, press the pencil, search for `ONLINE ACCOUNTS`, and fill in:

       const SUPABASE_URL = 'https://yourproject.supabase.co';
       const SUPABASE_KEY = 'sb_publishable_...';

The publishable key is meant to be public. **Never put the secret or service_role key in this file.**

Good to know:

- The free plan pauses a project after about a week without use. You can restart it from the Supabase dashboard.
- "Forgot password" only works for your friends after you connect an email service (custom SMTP) in Supabase.
- Your friends' emails and step counts are stored in your project. Tell them, and delete their account if they ask.

## 3. Real steps (iPhone Shortcut)

Create a shortcut called **Feed my pet** with these actions:

1. **Find Health Samples**: Type is **Steps**, Start Date **is today**
2. **Calculate Statistics**: **Sum** of the Health Samples
3. **Round Number**: to the ones place
4. **Text**: `https://xdnido.github.io/step-pets/#steps=` followed by the **Rounded Number** variable
5. **Open URLs**: the Text

Run it once and allow access to Health. Then use **Share > Add to Home Screen**, and share the shortcut with your friends through an iCloud link.

- **Is the number too high?** An iPhone and Apple Watch can both record the same walk. Compare with the Health app, and if it doesn't match, add a **Source** filter in action 1 so only one device counts.
- **Yesterday's late steps:** repeat actions 1 to 3 for yesterday, and end the link with `&y=` followed by that number. Without this, steps walked after the last visit of the day are lost.
- Always open the game with the shortcut. A saved website icon has its own separate sign-in.
