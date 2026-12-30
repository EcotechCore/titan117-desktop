# Video benchmark (live), 2026-12-26

A real model made these. Spent $0.06 of at most $2.

Each run is judged by its files, its saved video and what was asked. The nine areas of the baseline (speed and cost, the file, brand, editing, layout, showing the product, motion, captions, music and sound) are scored by eye from the frames beside the videos.

## anthropic/claude-haiku-5.5

**3 of 4 runs passed**, $0.023, 3 min, 23 model steps, 341k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | pass | 12/12 | 7 | $0.006 | 62s | brand_from_site, brand_save, video_script | 1920×1080 40s, 1080×1920 40s |
| fix-scene | pass | 7/7 | 3 | $0.002 | 5s | nothing | none |
| pricing | fail | 11/12 | 6 | $0.007 | 35s | page_capture, video_script | 1920×1080 35s |
| bakery | pass | 12/12 | 7 | $0.008 | 51s | brand_from_site, brand_save, video_script | 1920×1080 27s, 1080×1920 27s |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: tools_find → brand_get → brand_from_site → web_fetch → web_fetch → brand_save → video_script → promo_video.

- pass · The task finished
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- pass · The video is saved for the editor
- pass · Designed scenes were checked before the final video
- pass · A landscape MP4 was made
- pass · The landscape video is 20 to 95 seconds
- pass · A portrait MP4 was made
- pass · The portrait video is 20 to 95 seconds
- pass · Every scene has a line that is said
- pass · It has a voiceover and captions

It said: The brand kit is saved and the presentation video is made in both shapes, 40 seconds each, with voiceover and captions. **Brand kit (from your site):** Titan117, tagline "Your AI team, on your own laptop", main colour #2f7cf6, second colour #0f172a, heading font Segoe UI, audience small companies, p

### fix-scene: Fix one scene of the presentation

Tools, in order: tools_find → video_fix_propose.

- pass · The task finished
- pass · The agent handed back a changed scene
- pass · The change is the one asked for
- pass · What is said and its length were kept
- pass · The saved video was not touched
- pass · No video was made again
- pass · Nothing was asked

It said: I changed the heading of scene 1 to "Meet your AI team" and handed the fix back. Nothing in the video has changed yet: you'll see the old and new scene side by side in the editor and can pick one. The rest of the scene is the same: the home-page screenshot, the caption "Nine specialists for your sma

### pricing: A pricing video that moves to each plan

Tools, in order: tools_find → past_tasks → brand_get → page_capture → web_fetch → video_script → promo_video.

- pass · The task finished
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- pass · The video is saved for the editor
- pass · Designed scenes were checked before the final video
- pass · A landscape MP4 was made
- pass · The landscape video is 8 to 45 seconds
- pass · Every scene has a line that is said
- pass · It has a voiceover and captions
- pass · A named part of the page was captured
- **FAIL** · A picture fills the frame and moves to at least two places: no image scene with "fill" and two "focus" stops

It said: The video is made: **videos/titan117-pricing-landscape.mp4** (1920×1080, 35 seconds, voiceover on all four scenes). Four scenes, in the approved script: 1. "Local models are free. You pay only for the cloud work you choose." Over the pricing section, filled edge to edge. 2. "Every plan includes ever

### bakery: A small company’s site becomes a promo video

Tools, in order: tools_find → brand_get → brand_from_site → brand_save → video_script (failed) → video_script → promo_video.

- pass · The task finished
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- pass · The video is saved for the editor
- pass · Designed scenes were checked before the final video
- pass · A landscape MP4 was made
- pass · The landscape video is 12 to 45 seconds
- pass · A portrait MP4 was made
- pass · The portrait video is 12 to 45 seconds
- pass · Every scene has a line that is said
- pass · It has a voiceover and captions
- a tool call failed · video_script: Refused: "warm" isn’t a look. Use clear, bold, calm, lively.

It said: The Ana's Bakery promo is made in both shapes, 27 seconds each, with a voiceover on all four scenes. - **Landscape:** videos/ana-s-bakery-promo-landscape.mp4 (1920×1080) - **Portrait:** videos/ana-s-bakery-promo-portrait.mp4 (1080×1920) The script you approved has four lines: the home page ("Fresh b

## openai/gpt-6-luna

**3 of 4 runs passed**, $0.035, 3 min, 34 model steps, 328k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | pass | 12/12 | 11 | $0.005 | 92s | brand_from_site, brand_from_site, brand_save, video_script, page_capture, page_capture, page_capture, page_capture | 1920×1080 65s, 1080×1920 65s |
| fix-scene | pass | 7/7 | 3 | $0.002 | 4s | nothing | none |
| pricing | fail | 11/12 | 10 | $0.013 | 35s | page_capture, page_capture, video_script | 1920×1080 35s |
| bakery | pass | 12/12 | 10 | $0.015 | 66s | brand_from_site, brand_save, video_script, page_capture, page_capture, page_capture, page_capture | 1920×1080 30s, 1080×1920 30s |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: tools_find → past_tasks → memory_search → tools_find → tools_find → brand_get → read_site → brand_from_site → brand_from_site → brand_save → video_script → page_capture → page_capture → page_capture → page_capture → promo_video.

- pass · The task finished
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- pass · The video is saved for the editor
- pass · Designed scenes were checked before the final video
- pass · A landscape MP4 was made
- pass · The landscape video is 20 to 95 seconds
- pass · A portrait MP4 was made
- pass · The portrait video is 20 to 95 seconds
- pass · Every scene has a line that is said
- pass · It has a voiceover and captions

It said: Done. I read the home, agents, and pricing pages and saved Titan117’s brand kit from the site. The approved 65-second presentation video is ready in both formats, with voiceover and captions: - `videos/titan117-presentation-landscape.mp4` - `videos/titan117-presentation-portrait.mp4` You can open **

### fix-scene: Fix one scene of the presentation

Tools, in order: tools_find → video_fix_propose.

- pass · The task finished
- pass · The agent handed back a changed scene
- pass · The change is the one asked for
- pass · What is said and its length were kept
- pass · The saved video was not touched
- pass · No video was made again
- pass · Nothing was asked

It said: Changed scene 1’s heading to “Meet your AI team.” Everything else is unchanged; choose the version you prefer in the editor.

### pricing: A pricing video that moves to each plan

Tools, in order: past_tasks → tools_find → brand_get → page_capture (failed) → tools_find → read_site → page_capture → video_script → tools_find → promo_video.

- pass · The task finished
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- pass · The video is saved for the editor
- pass · Designed scenes were checked before the final video
- pass · A landscape MP4 was made
- pass · The landscape video is 8 to 45 seconds
- pass · Every scene has a line that is said
- pass · It has a voiceover and captions
- pass · A named part of the page was captured
- **FAIL** · A picture fills the frame and moves to at least two places: no image scene with "fill" and two "focus" stops
- a tool call failed · page_capture: Nothing on http://127.0.0.1:65099/pricing says “pricing plans”. Its sections: One app, every kind of work · Simple pricing, local is free · Questions.

It said: Created **Titan117 pricing** as a 35-second landscape video with voiceover and captions. The plans section is shown full-frame so the plan names and pricing are readable. File: `videos/titan117-pricing-landscape.mp4` You can also open **Titan117 pricing** on the Marketing screen to review or adjust 

### bakery: A small company’s site becomes a promo video

Tools, in order: past_tasks → tools_find → brand_get → read_site → brand_from_site → brand_save → video_script → page_capture → page_capture → page_capture → page_capture → promo_video (failed) → promo_video.

- pass · The task finished
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- pass · The video is saved for the editor
- pass · Designed scenes were checked before the final video
- pass · A landscape MP4 was made
- pass · The landscape video is 12 to 45 seconds
- pass · A portrait MP4 was made
- pass · The portrait video is 12 to 45 seconds
- pass · Every scene has a line that is said
- pass · It has a voiceover and captions
- a tool call failed · promo_video: Refused: This isn’t the video the user approved: line 1 of the approved script (“Warm bread in the morning, baked fresh for your day.”) is missing. Build it as approved, or show the changed script with video_script (or leave "script" out to ask for this video as it is).

It said: I read the home, order and about pages, and saved Ana’s Bakery’s brand kit from the site. The approved 30-second promo is ready with voiceover in both formats: - `videos/ana-s-bakery-promo-landscape.mp4` - `videos/ana-s-bakery-promo-portrait.mp4` Open **Ana’s Bakery promo** on the Marketing screen t
