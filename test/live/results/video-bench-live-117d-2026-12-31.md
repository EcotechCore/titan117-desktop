# Video benchmark (live-117d), 2026-12-31

A real model made these. Spent $0.05 of at most $2.

Each run is judged by its files, its saved video and what was asked. The nine areas of the baseline (speed and cost, the file, brand, editing, layout, showing the product, motion, captions, music and sound) are scored by eye from the frames beside the videos.

## openai/gpt-6-luna

**4 of 4 runs passed**, $0.055, 9 min, 33 model steps, 477k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | pass | 13/13 | 9 | $0.006 | 261s | brand_from_site, brand_save, page_capture, video_script | 1920×1080 46s, 1080×1920 46s |
| fix-scene | pass | 7/7 | 4 | $0.012 | 31s | nothing | none |
| pricing | pass | 13/13 | 11 | $0.021 | 118s | page_capture, page_capture, page_capture, video_script | 1920×1080 28s |
| bakery | pass | 13/13 | 9 | $0.016 | 132s | brand_from_site, brand_save, page_capture, page_capture, video_script | 1920×1080 17s, 1080×1920 17s |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: tools_find → past_tasks → brand_get → brand_from_site → brand_save → page_capture → video_script → promo_video → promo_video.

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

It said: Saved the Titan117 brand kit from the home, agents and pricing pages, then created the 46-second presentation video in landscape and portrait with Sarah’s voiceover and captions. The MP4s and caption files are saved under `videos/`. You can also open **Titan117 presentation** on the Marketing screen

### fix-scene: Fix one scene of the presentation

Tools, in order: tools_find → video_check → video_fix_propose.

- pass · The task finished
- pass · The agent handed back a changed scene
- pass · The change is the one asked for
- pass · What is said and its length were kept
- pass · The saved video was not touched
- pass · No video was made again
- pass · Nothing was asked

It said: Changed only the heading to **“Meet your AI team”** and checked the scene in landscape and portrait. It’s ready to review side by side in the editor; nothing changes unless you choose it.

### pricing: A pricing video that moves to each plan

Tools, in order: past_tasks → brand_get → page_capture → page_capture → page_capture → tools_find → picture_areas → video_script → promo_video → video_parts → promo_video.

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
- pass · A picture fills the frame and something moves to at least two places of it

It said: Made **Titan117 pricing** as a 28-second landscape video with Sarah’s voiceover and captions. It shows the pricing section—not the top of the page—and names Starter, Pro, and Team. Files are in `videos/`: the MP4 and matching `.vtt` and `.srt` captions. You can also open **Titan117 pricing** on the 

### bakery: A small company’s site becomes a promo video

Tools, in order: past_tasks → tools_find → brand_get → brand_from_site → brand_save → page_capture → page_capture → video_script → promo_video.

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

It said: Saved Ana’s Bakery’s brand kit from the home, order, and about pages, then made the landscape and portrait promo videos with Sarah’s voiceover and captions. **One mismatch:** both videos are 17 seconds, shorter than your requested 20–35 seconds. The MP4s and caption files are in `videos/`. I can pre
