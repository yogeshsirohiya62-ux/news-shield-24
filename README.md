# NewsShield Fake News Detection System

NewsShield is a starter full-stack fake news detection website built with plain HTML, CSS, JavaScript, Node.js, and SQLite.

## Features

- News-channel style homepage
- Dedicated panels for trending verified news and fake news
- Claim verification box for text, source URLs, and pasted or uploaded images
- Node.js JSON API
- SQLite database seeded with trusted news sources and fake-news records
- Optional live website cross-check against trusted domains

## Run

```powershell
node server.js
```

Then open `http://localhost:3000`.

## API

- `GET /api/dashboard`
- `POST /api/verify`

Example request body:

```json
{
  "text": "Weather department issues orange alert for heavy coastal rainfall this weekend",
  "sourceUrl": "https://www.reuters.com/world/",
  "imageData": "",
  "imageName": ""
}
```

## Notes

- The app tries to create the database at `data/newswatch.db` and falls back to your system temp folder if the local drive blocks SQLite writes.
- The current image flow supports pasted or uploaded images as supporting evidence and exact image-hash matches.
- Live website verification depends on outbound internet access when the app is running.
