# Privacy

> **Draft.** The parts in {{double braces}} are still to be filled in by the site's owner. This page
> describes what the site's code does; it is not legal advice.

Last updated: {{PRIVACY_DATE}}

{{OWNER_LEGAL_NAME}} ("we", "us") runs qblur at qblur.com. qblur is built so that we learn as little
about you as possible: there are no accounts, and your pictures never leave your device. Questions:
[{{CONTACT_EMAIL}}](mailto:{{CONTACT_EMAIL}}).

## Your pictures stay on your device

Every photo, video or GIF you open in the editor or the small apps (profile picture,
make it move, fancy text) is read and filtered **in your browser**. It is not uploaded to us or to
anyone else. The same goes for the selection tools: "find objects" runs its neural network (MobileSAM)
in your browser, from a file our site serves; what it sees is never sent anywhere. What you download
is made on your device too.

## What is stored on your device

The site keeps a few things in your browser's local storage, so they are there next time. They stay on
your device; we never receive them. Clearing the site's data in your browser removes them.

- filters you save in the editor ("Your saved filters");
- your choices: which panels are open, and which object model to use.

There are **no cookies** and **no advertising** on qblur. Visits are counted by Cloudflare Web Analytics
(below), which sets no cookies, stores nothing on your device and doesn't follow you from site to site.

## Share links

A link you copy carries the filter itself after the `#` in the address. Browsers don't send that part
to the server, so when someone opens your link, the filter goes from the link to their browser, not
through us. A link carries the filter, never the picture.

## Who else is involved

| Service | Why | What they receive |
|---|---|---|
| {{HOSTING_PROVIDER}} | serves the site's files | the standard information any web request carries — your IP address, browser type, the address requested, the time — kept in their logs under their own policy |
| jsDelivr (`cdn.jsdelivr.net`) | the math libraries the pages run on (MathZetta and Inline Math) | the same request information, when your browser fetches them |
| Cloudflare Web Analytics (`static.cloudflareinsights.com`) | counts visits to qblur's pages and measures how fast they load | from a small script on each page: the page's address, the page that linked to it, your browser, system and kind of device, your country (worked out from your address, which is not kept) and loading times. Nothing about your pictures or filters |
| Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) | the lettering on the Fancy text page, and the fonts you pick for text on a picture | the same request information, when your browser fetches a font |
| A font address you type in | text in that font | the same request information, from that address's owner |

The sample photos' credits link to Unsplash and Pexels; those sites see you only if you follow a link.
We don't sell or share information about you, and we hold none to sell.

## Children

qblur collects no personal information from anyone, children included. If you believe otherwise,
contact us and we'll look into it.

## Your rights

Depending on where you live (for example under the GDPR in the EU and UK, or the CCPA in California),
you may have rights to access, correct or delete data about you. Since we hold none beyond what our
hosting provider logs, the most useful step is usually to clear the site's data in your browser. For
anything else, contact [{{CONTACT_EMAIL}}](mailto:{{CONTACT_EMAIL}}); we'll answer within {{RESPONSE_DAYS}} days. You can also complain to
your local data protection authority.

## Changes

We'll update this page when the site's practices change, and the date above.

## Contact

{{OWNER_LEGAL_NAME}} · [{{CONTACT_EMAIL}}](mailto:{{CONTACT_EMAIL}})
