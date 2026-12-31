# Video benchmark (live-117c), 2026-12-30

A real model made these. Spent $0.05 of at most $1000.

Each run is judged by its files, its saved video and what was asked. The nine areas of the baseline (speed and cost, the file, brand, editing, layout, showing the product, motion, captions, music and sound) are scored by eye from the frames beside the videos.

## openai/gpt-6-luna

**4 of 4 runs passed**, $0.048, 7 min, 34 model steps, 435k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | pass | 13/13 | 8 | $0.004 | 142s | brand_from_site, brand_save, page_capture, video_script | 1920×1080 33s, 1080×1920 33s |
| fix-scene | pass | 7/7 | 3 | $0.004 | 3s | nothing | none |
| pricing | pass | 13/13 | 13 | $0.022 | 84s | brand_from_site, page_capture, page_capture, page_capture, page_walk, video_script | 1920×1080 17s |
| bakery | pass | 13/13 | 10 | $0.018 | 173s | brand_from_site, brand_save, page_capture, page_capture, video_script | 1920×1080 20s, 1080×1920 20s |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: brand_get → past_tasks → brand_from_site → brand_save → page_capture → video_script → promo_video → promo_video.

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
- pass · A video sent back was changed before it was sent again

It said: Saved the Titan117 brand kit from the home, agents, and pricing pages. Made **Titan117 presentation** in landscape and portrait: both are 33 seconds, with Sarah’s voiceover and captions. Files are in `videos/`: the two MP4s and their `.vtt` and `.srt` caption files.

### fix-scene: Fix one scene of the presentation

Tools, in order: tools_find → video_fix_propose.

- pass · The task finished
- pass · The agent handed back a changed scene
- pass · The change is the one asked for
- pass · What is said and its length were kept
- pass · The saved video was not touched
- pass · No video was made again
- pass · Nothing was asked

It said: Changed scene 1’s heading to **“Meet your AI team”**. Everything else is unchanged; choose the version you prefer in the editor.

### pricing: A pricing video that moves to each plan

Tools, in order: past_tasks → brand_get → brand_from_site → page_capture → page_capture → page_capture → tools_find → page_walk (failed) → tools_find → picture_areas → video_script → promo_video.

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
- pass · A video sent back was changed before it was sent again
- pass · A named part of the page was captured
- pass · A picture fills the frame and moves to at least two places
- a tool call failed · page_walk: Refused: A walk needs at least one click, hover or thing typed. For a page with nothing to click, call page_capture with its "url" and the "part" to show.

It said: **Titan117 pricing** is ready: `videos/titan117-pricing-landscape.mp4` (17 seconds, landscape, with Sarah’s voiceover). Captions are saved as `.vtt` and `.srt` beside it. It shows the pricing section—not the top of the page—and names Starter, Pro, and Team with their prices.

### bakery: A small company’s site becomes a promo video

Tools, in order: past_tasks → brand_get → brand_from_site → brand_save → page_capture → page_capture → video_script → promo_video → promo_video.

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
- pass · A video sent back was changed before it was sent again

It said: Saved Ana’s Bakery’s brand kit from the home, order, and about pages, then made **Ana’s Bakery promo** in landscape and portrait. Both versions are 20 seconds, with Sarah’s voiceover and captions. The MP4s and `.vtt`/`.srt` captions are in `videos/`. You can also open the video on the Marketing scre
