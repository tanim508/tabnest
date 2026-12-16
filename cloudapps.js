'use strict';
// The apps a Cloud Device can have. They open as the real websites, so they are always the newest version.
// "Installed" apps sit on the device's home screen. Everything else waits in Tab Nest Store, one click away.
// line: name | link | category | installed from the start (1) | kind (b = a browser)
const CATS = ['Browsers', 'Social', 'Messaging', 'Video & Music', 'Google', 'Microsoft', 'Shopping', 'Money & Work', 'Travel & Food', 'News & Learn', 'Games', 'Tools'];
const RAW = `
Chrome|https://www.google.com/|Browsers|1|chrome
Chrome Beta|https://www.google.com/|Browsers|1|chromebeta
Brave Search|https://search.brave.com/|Browsers|0
DuckDuckGo|https://duckduckgo.com/|Browsers|0
Bing|https://www.bing.com/|Browsers|0
Yahoo|https://www.yahoo.com/|Browsers|0
Facebook|https://m.facebook.com/|Social|1
Instagram|https://www.instagram.com/|Social|1
TikTok|https://www.tiktok.com/|Social|1
X|https://x.com/|Social|1
Snapchat|https://web.snapchat.com/|Social|1
LinkedIn|https://www.linkedin.com/|Social|1
Pinterest|https://www.pinterest.com/|Social|1
Reddit|https://www.reddit.com/|Social|1
Threads|https://www.threads.net/|Social|0
Tumblr|https://www.tumblr.com/|Social|0
Quora|https://www.quora.com/|Social|0
Bluesky|https://bsky.app/|Social|0
Mastodon|https://mastodon.social/|Social|0
VK|https://vk.com/|Social|0
Likee|https://likee.video/|Social|0
Medium|https://medium.com/|Social|0
Tinder|https://tinder.com/|Social|0
Bumble|https://bumble.com/|Social|0
WhatsApp|https://web.whatsapp.com/|Messaging|1
Messenger|https://www.messenger.com/|Messaging|1
Telegram|https://web.telegram.org/|Messaging|1
Discord|https://discord.com/app|Messaging|1
Viber|https://account.viber.com/|Messaging|0
Imo|https://imo.im/|Messaging|0
Skype|https://web.skype.com/|Messaging|0
Slack|https://app.slack.com/|Messaging|0
Signal|https://signal.org/|Messaging|0
Zoom|https://app.zoom.us/wc|Messaging|0
Google Meet|https://meet.google.com/|Messaging|0
YouTube|https://m.youtube.com/|Video & Music|1
YouTube Music|https://music.youtube.com/|Video & Music|0
Netflix|https://www.netflix.com/|Video & Music|1
Spotify|https://open.spotify.com/|Video & Music|1
Prime Video|https://www.primevideo.com/|Video & Music|0
Disney+|https://www.disneyplus.com/|Video & Music|0
Max|https://www.max.com/|Video & Music|0
Hulu|https://www.hulu.com/|Video & Music|0
Twitch|https://www.twitch.tv/|Video & Music|0
Vimeo|https://vimeo.com/|Video & Music|0
Dailymotion|https://www.dailymotion.com/|Video & Music|0
SoundCloud|https://soundcloud.com/|Video & Music|0
Deezer|https://www.deezer.com/|Video & Music|0
Apple Music|https://music.apple.com/|Video & Music|0
Crunchyroll|https://www.crunchyroll.com/|Video & Music|0
Hotstar|https://www.hotstar.com/|Video & Music|0
Chorki|https://www.chorki.com/|Video & Music|0
Bioscope|https://www.bioscopelive.com/|Video & Music|0
IMDb|https://m.imdb.com/|Video & Music|0
Gmail|https://mail.google.com/|Google|1
Maps|https://www.google.com/maps|Google|1
Drive|https://drive.google.com/|Google|1
Photos|https://photos.google.com/|Google|1
Calendar|https://calendar.google.com/|Google|1
Translate|https://translate.google.com/|Google|1
Play Store|https://play.google.com/store|Google|0
Docs|https://docs.google.com/document/|Google|0
Sheets|https://docs.google.com/spreadsheets/|Google|0
Slides|https://docs.google.com/presentation/|Google|0
Google News|https://news.google.com/|Google|0
Keep|https://keep.google.com/|Google|0
Gemini|https://gemini.google.com/|Google|0
Google Pay|https://pay.google.com/|Google|0
Outlook|https://outlook.live.com/|Microsoft|0
Teams|https://teams.microsoft.com/|Microsoft|0
OneDrive|https://onedrive.live.com/|Microsoft|0
Office|https://www.office.com/|Microsoft|0
Word|https://www.office.com/launch/word|Microsoft|0
Excel|https://www.office.com/launch/excel|Microsoft|0
Amazon|https://www.amazon.com/|Shopping|1
eBay|https://www.ebay.com/|Shopping|0
AliExpress|https://www.aliexpress.com/|Shopping|0
Alibaba|https://www.alibaba.com/|Shopping|0
Daraz|https://www.daraz.com.bd/|Shopping|0
Temu|https://www.temu.com/|Shopping|0
Shein|https://www.shein.com/|Shopping|0
Walmart|https://www.walmart.com/|Shopping|0
Etsy|https://www.etsy.com/|Shopping|0
Flipkart|https://www.flipkart.com/|Shopping|0
Rakuten|https://www.rakuten.com/|Shopping|0
bKash|https://www.bkash.com/|Money & Work|0
Nagad|https://nagad.com.bd/|Money & Work|0
PayPal|https://www.paypal.com/|Money & Work|0
Binance|https://www.binance.com/|Money & Work|0
Wise|https://wise.com/|Money & Work|0
Payoneer|https://www.payoneer.com/|Money & Work|0
Upwork|https://www.upwork.com/|Money & Work|0
Fiverr|https://www.fiverr.com/|Money & Work|0
Freelancer|https://www.freelancer.com/|Money & Work|0
Notion|https://www.notion.so/|Money & Work|0
Trello|https://trello.com/|Money & Work|0
Dropbox|https://www.dropbox.com/|Money & Work|0
Canva|https://www.canva.com/|Money & Work|0
GitHub|https://github.com/|Money & Work|0
Figma|https://www.figma.com/|Money & Work|0
Booking|https://www.booking.com/|Travel & Food|0
Airbnb|https://www.airbnb.com/|Travel & Food|0
Uber|https://m.uber.com/|Travel & Food|0
Pathao|https://pathao.com/|Travel & Food|0
Foodpanda|https://www.foodpanda.com.bd/|Travel & Food|0
TripAdvisor|https://www.tripadvisor.com/|Travel & Food|0
Skyscanner|https://www.skyscanner.net/|Travel & Food|0
Wikipedia|https://www.wikipedia.org/|News & Learn|1
BBC|https://www.bbc.com/|News & Learn|0
CNN|https://edition.cnn.com/|News & Learn|0
Prothom Alo|https://www.prothomalo.com/|News & Learn|0
The Daily Star|https://www.thedailystar.net/|News & Learn|0
Weather|https://weather.com/|News & Learn|0
Duolingo|https://www.duolingo.com/|News & Learn|0
Khan Academy|https://www.khanacademy.org/|News & Learn|0
Coursera|https://www.coursera.org/|News & Learn|0
Stack Overflow|https://stackoverflow.com/|News & Learn|0
Roblox|https://www.roblox.com/|Games|0
Chess.com|https://www.chess.com/|Games|0
Lichess|https://lichess.org/|Games|0
Poki|https://poki.com/|Games|0
Steam|https://store.steampowered.com/|Games|0
Epic Games|https://store.epicgames.com/|Games|0
Miniclip|https://www.miniclip.com/|Games|0
ChatGPT|https://chatgpt.com/|Tools|1
Claude|https://claude.ai/|Tools|0
Perplexity|https://www.perplexity.ai/|Tools|0
Speedtest|https://www.speedtest.net/|Tools|1
My IP|https://ipinfo.io/|Tools|0
Fast.com|https://fast.com/|Tools|0
Proton Mail|https://mail.proton.me/|Tools|0
Yahoo Mail|https://mail.yahoo.com/|Tools|0
Zoho Mail|https://mail.zoho.com/|Tools|0
Temp Mail|https://temp-mail.org/|Tools|0
QR Code Maker|https://www.qr-code-generator.com/|Tools|0
Calculator|https://www.google.com/search?q=calculator|Tools|0
Clock|https://www.google.com/search?q=time+now|Tools|0
Opera|https://www.opera.com/|Browsers|0
Ecosia|https://www.ecosia.org/|Browsers|0
Startpage|https://www.startpage.com/|Browsers|0
Yandex|https://yandex.com/|Browsers|0
Baidu|https://www.baidu.com/|Browsers|0
Naver|https://www.naver.com/|Browsers|0
Qwant|https://www.qwant.com/|Browsers|0
LINE|https://line.me/|Messaging|0
WeChat|https://web.wechat.com/|Messaging|0
Kakao|https://www.kakaocorp.com/|Messaging|0
Element|https://app.element.io/|Messaging|0
Amazon Prime Video|https://www.primevideo.com/|Video & Music|0
HBO Max|https://www.max.com/|Video & Music|0
Bilibili|https://www.bilibili.com/|Video & Music|0
Tidal|https://tidal.com/|Video & Music|0
Pandora|https://www.pandora.com/|Video & Music|0
Audiomack|https://audiomack.com/|Video & Music|0
Bongo|https://bongobd.com/|Video & Music|0
Rumble|https://rumble.com/|Video & Music|0
Google Drive|https://drive.google.com/|Google|0
Google Photos|https://photos.google.com/|Google|0
Google Calendar|https://calendar.google.com/|Google|0
Google Docs|https://docs.google.com/document/|Google|0
Google Sheets|https://docs.google.com/spreadsheets/|Google|0
Google Slides|https://docs.google.com/presentation/|Google|0
Google Translate|https://translate.google.com/|Google|0
Google Keep|https://keep.google.com/|Google|0
Google Earth|https://earth.google.com/web/|Google|0
Google Play|https://play.google.com/store|Google|0
Google Forms|https://docs.google.com/forms/|Google|0
Google Classroom|https://classroom.google.com/|Google|0
Google Scholar|https://scholar.google.com/|Google|0
Blogger|https://www.blogger.com/|Google|0
Microsoft Teams|https://teams.microsoft.com/|Microsoft|0
PowerPoint|https://www.microsoft365.com/launch/powerpoint|Microsoft|0
OneNote|https://www.onenote.com/notebooks|Microsoft|0
Copilot|https://copilot.microsoft.com/|Microsoft|0
LinkedIn Learning|https://www.linkedin.com/learning/|Microsoft|0
Azure|https://portal.azure.com/|Microsoft|0
Xbox|https://www.xbox.com/|Microsoft|0
Skype Web|https://web.skype.com/|Microsoft|0
Shopify|https://www.shopify.com/|Shopping|0
Target|https://www.target.com/|Shopping|0
Best Buy|https://www.bestbuy.com/|Shopping|0
IKEA|https://www.ikea.com/|Shopping|0
Mercari|https://www.mercari.com/|Shopping|0
Lazada|https://www.lazada.com/|Shopping|0
Shopee|https://shopee.com/|Shopping|0
Zalando|https://www.zalando.com/|Shopping|0
Wish|https://www.wish.com/|Shopping|0
OLX|https://www.olx.com/|Shopping|0
Craigslist|https://www.craigslist.org/|Shopping|0
Facebook Marketplace|https://www.facebook.com/marketplace/|Shopping|0
Coinbase|https://www.coinbase.com/|Money & Work|0
Indeed|https://www.indeed.com/|Money & Work|0
Glassdoor|https://www.glassdoor.com/|Money & Work|0
Bdjobs|https://www.bdjobs.com/|Money & Work|0
Asana|https://app.asana.com/|Money & Work|0
Jira|https://www.atlassian.com/software/jira|Money & Work|0
Monday|https://monday.com/|Money & Work|0
ClickUp|https://app.clickup.com/|Money & Work|0
Airtable|https://airtable.com/|Money & Work|0
Evernote|https://evernote.com/|Money & Work|0
Box|https://www.box.com/|Money & Work|0
Mailchimp|https://mailchimp.com/|Money & Work|0
HubSpot|https://app.hubspot.com/|Money & Work|0
Zendesk|https://www.zendesk.com/|Money & Work|0
Salesforce|https://www.salesforce.com/|Money & Work|0
QuickBooks|https://quickbooks.intuit.com/|Money & Work|0
Stripe|https://dashboard.stripe.com/|Money & Work|0
Gumroad|https://gumroad.com/|Money & Work|0
Patreon|https://www.patreon.com/|Money & Work|0
Adobe|https://www.adobe.com/|Money & Work|0
WordPress|https://wordpress.com/|Money & Work|0
Wix|https://www.wix.com/|Money & Work|0
Squarespace|https://www.squarespace.com/|Money & Work|0
Cloudflare|https://dash.cloudflare.com/|Money & Work|0
GitLab|https://gitlab.com/|Money & Work|0
Bitbucket|https://bitbucket.org/|Money & Work|0
Vercel|https://vercel.com/|Money & Work|0
Netlify|https://www.netlify.com/|Money & Work|0
Hugging Face|https://huggingface.co/|Money & Work|0
Lyft|https://www.lyft.com/|Travel & Food|0
Grab|https://www.grab.com/|Travel & Food|0
Bolt|https://bolt.eu/|Travel & Food|0
Expedia|https://www.expedia.com/|Travel & Food|0
Agoda|https://www.agoda.com/|Travel & Food|0
Trip.com|https://www.trip.com/|Travel & Food|0
Kayak|https://www.kayak.com/|Travel & Food|0
Google Flights|https://www.google.com/travel/flights|Travel & Food|0
Google Maps|https://maps.google.com/|Travel & Food|0
Waze|https://www.waze.com/live-map|Travel & Food|0
OpenStreetMap|https://www.openstreetmap.org/|Travel & Food|0
DoorDash|https://www.doordash.com/|Travel & Food|0
Uber Eats|https://www.ubereats.com/|Travel & Food|0
Zomato|https://www.zomato.com/|Travel & Food|0
Swiggy|https://www.swiggy.com/|Travel & Food|0
Deliveroo|https://deliveroo.co.uk/|Travel & Food|0
HungerStation|https://hungerstation.com/|Travel & Food|0
Yelp|https://www.yelp.com/|Travel & Food|0
Shohoz|https://www.shohoz.com/|Travel & Food|0
Biman Bangladesh|https://www.biman-airlines.com/|Travel & Food|0
Emirates|https://www.emirates.com/|Travel & Food|0
Qatar Airways|https://www.qatarairways.com/|Travel & Food|0
Hotels.com|https://www.hotels.com/|Travel & Food|0
Reuters|https://www.reuters.com/|News & Learn|0
Al Jazeera|https://www.aljazeera.com/|News & Learn|0
The Guardian|https://www.theguardian.com/|News & Learn|0
New York Times|https://www.nytimes.com/|News & Learn|0
Bloomberg|https://www.bloomberg.com/|News & Learn|0
Forbes|https://www.forbes.com/|News & Learn|0
TechCrunch|https://techcrunch.com/|News & Learn|0
The Verge|https://www.theverge.com/|News & Learn|0
Hacker News|https://news.ycombinator.com/|News & Learn|0
Bangla Tribune|https://www.banglatribune.com/|News & Learn|0
Kaler Kantho|https://www.kalerkantho.com/|News & Learn|0
Jagonews24|https://www.jagonews24.com/|News & Learn|0
ESPN|https://www.espn.com/|News & Learn|0
Cricbuzz|https://www.cricbuzz.com/|News & Learn|0
ESPNcricinfo|https://www.espncricinfo.com/|News & Learn|0
Udemy|https://www.udemy.com/|News & Learn|0
edX|https://www.edx.org/|News & Learn|0
Quizlet|https://quizlet.com/|News & Learn|0
Grammarly|https://app.grammarly.com/|News & Learn|0
W3Schools|https://www.w3schools.com/|News & Learn|0
MDN|https://developer.mozilla.org/|News & Learn|0
Goodreads|https://www.goodreads.com/|News & Learn|0
Britannica|https://www.britannica.com/|News & Learn|0
WebMD|https://www.webmd.com/|News & Learn|0
Minecraft|https://www.minecraft.net/|Games|0
Fortnite|https://www.fortnite.com/|Games|0
Itch.io|https://itch.io/|Games|0
Crazy Games|https://www.crazygames.com/|Games|0
Friv|https://www.friv.com/|Games|0
Y8|https://www.y8.com/|Games|0
Newgrounds|https://www.newgrounds.com/|Games|0
GOG|https://www.gog.com/|Games|0
Battle.net|https://www.blizzard.com/|Games|0
EA|https://www.ea.com/|Games|0
Ubisoft|https://www.ubisoft.com/|Games|0
PlayStation|https://www.playstation.com/|Games|0
Nintendo|https://www.nintendo.com/|Games|0
Lichess TV|https://lichess.org/tv|Games|0
Wordle|https://www.nytimes.com/games/wordle/|Games|0
2048|https://play2048.co/|Games|0
Cloud Gaming|https://www.xbox.com/play|Games|0
Translate Web|https://www.deepl.com/translator|Tools|0
DeepL|https://www.deepl.com/|Tools|0
Pastebin|https://pastebin.com/|Tools|0
WeTransfer|https://wetransfer.com/|Tools|0
TinyPNG|https://tinypng.com/|Tools|0
Remove.bg|https://www.remove.bg/|Tools|0
Photopea|https://www.photopea.com/|Tools|0
Bitly|https://bitly.com/|Tools|0
Linktree|https://linktr.ee/|Tools|0
Whois|https://who.is/|Tools|0
DNS Checker|https://dnschecker.org/|Tools|0
BrowserLeaks|https://browserleaks.com/|Tools|0
Pixelscan|https://pixelscan.net/|Tools|0
CreepJS|https://abrahamjuliot.github.io/creepjs/|Tools|0
Whoer|https://whoer.net/|Tools|0
IPLeak|https://ipleak.net/|Tools|0
Have I Been Pwned|https://haveibeenpwned.com/|Tools|0
Mailinator|https://www.mailinator.com/|Tools|0
Guerrilla Mail|https://www.guerrillamail.com/|Tools|0
10 Minute Mail|https://10minutemail.net/|Tools|0
Tutanota|https://app.tuta.com/|Tools|0
iCloud|https://www.icloud.com/|Tools|0
App Store|https://apps.apple.com/|Tools|0`;
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const CATALOG = RAW.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
  const [name, url, cat, d, kind] = l.split('|');
  return { key: 'a_' + slug(name), name, url, cat, on: d === '1', browser: kind || '' };
});
const byKey = new Map(CATALOG.map(a => [a.key, a]));
const DEFAULT_KEYS = CATALOG.filter(a => a.on).map(a => a.key);
module.exports = { CATS, CATALOG, byKey, DEFAULT_KEYS };
