# Video benchmark (live-117), 2026-12-30

A real model made these. Spent $1.77 of at most $2.

Each run is judged by its files, its saved video and what was asked. The nine areas of the baseline (speed and cost, the file, brand, editing, layout, showing the product, motion, captions, music and sound) are scored by eye from the frames beside the videos.

## openai/gpt-6-luna

**4 of 4 runs passed**, $0.095, 17 min, 62 model steps, 1297k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | pass | 13/13 | 29 | $0.018 | 612s | brand_from_site, brand_save, page_capture, page_capture, page_capture, video_script, page_walk, page_capture, page_capture, page_capture | 1920×1080 41s, 1080×1920 41s |
| fix-scene | pass | 7/7 | 6 | $0.012 | 31s | nothing | none |
| pricing | pass | 13/13 | 12 | $0.026 | 128s | page_capture, page_capture, video_script | 1920×1080 33s |
| bakery | pass | 13/13 | 15 | $0.038 | 229s | brand_from_site, brand_save, page_capture, page_capture, page_capture, page_capture, video_script, page_capture | 1920×1080 31s, 1080×1920 31s |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: tools_find → past_tasks → brand_get → brand_from_site → brand_save → page_capture → page_capture → page_capture → video_script → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → picture_areas → picture_areas → picture_areas → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → picture_areas → picture_areas → page_walk (failed) → page_capture → picture_areas → page_capture → picture_areas → page_capture → picture_areas → video_parts → promo_video → video_parts → promo_video (failed) → promo_video → promo_video.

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
- a tool call failed · page_walk: Refused: A walk needs at least one click, hover or thing typed.
- a tool call failed · promo_video: Refused: Part "two-close": "words": “your result” is 11 characters; a line there is at most 10, or it won’t fit. Say it shorter.

It said: Saved Titan117’s brand kit from the home, agents and pricing pages. Made the 41-second presentation video in both requested formats, with Sarah’s voiceover and caption files: - `videos/titan117-presentation-landscape.mp4` - `videos/titan117-presentation-portrait.mp4` One issue remains: in scene 3, t

### fix-scene: Fix one scene of the presentation

Tools, in order: past_tasks → tools_find → video_check → video_check → video_fix_propose.

- pass · The task finished
- pass · The agent handed back a changed scene
- pass · The change is the one asked for
- pass · What is said and its length were kept
- pass · The saved video was not touched
- pass · No video was made again
- pass · Nothing was asked

It said: Changed scene 1’s heading to “Meet your AI team” and checked it in landscape and portrait. The editor now shows the old and proposed versions side by side for you to choose.

### pricing: A pricing video that moves to each plan

Tools, in order: past_tasks → tools_find → brand_get → page_capture (failed) → page_capture → picture_areas → video_script → video_parts → video_parts → video_parts → video_parts → promo_video → promo_video.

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
- a tool call failed · page_capture: Nothing on http://127.0.0.1:55697/pricing says “Pricing plans”. Its sections: One app, every kind of work · Simple pricing, local is free · Questions.

It said: Made **Titan117 pricing** as a 33-second landscape video with Sarah’s voiceover and captions. It shows the pricing section—not the top of the page—and names Starter, Pro, and Team with their listed pricing. - Video: `videos/titan117-pricing-landscape.mp4` - Captions: `videos/titan117-pricing-landsca

### bakery: A small company’s site becomes a promo video

Tools, in order: past_tasks → tools_find → brand_get → brand_from_site → brand_save → page_capture → page_capture (failed) → page_capture → page_capture → video_script → video_parts → video_parts → video_parts → video_parts → video_parts → picture_areas → picture_areas → picture_areas → video_parts → video_parts → page_capture → picture_areas → video_parts → video_parts → promo_video → promo_video.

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
- a tool call failed · page_capture: Nothing on http://127.0.0.1:55698/about says “Why people come back”. Its sections: A family bakery since 2012.

It said: Saved **Ana’s Bakery’s brand kit** from the home, order, and about pages. The **31-second promo** is ready in landscape and portrait, with Sarah’s voiceover and captions: - `videos/ana-s-bakery-promo-landscape.mp4` - `videos/ana-s-bakery-promo-portrait.mp4` The matching `.vtt` and `.srt` caption fil

## anthropic/claude-opus-5.5

**0 of 3 runs passed**, $1.670, 15 min, 30 model steps, 790k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | fail | 5/11 | 13 | $0.570 | 421s | brand_from_site, brand_save, page_capture, page_capture, page_capture, video_script | none |
| fix-scene | skipped | 0/0 | 0 | $0.000 | 0s | nothing | none |
| pricing | fail | 11/13 | 9 | $0.506 | 230s | page_capture, video_script | 1920×1080 30s |
| bakery | fail | 5/11 | 8 | $0.594 | 259s | brand_from_site, brand_save, page_capture, page_capture, video_script | none |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: tools_find → past_tasks → tools_find → brand_get → brand_from_site → web_fetch → web_fetch → web_fetch → brand_save → page_capture → page_capture → page_capture → video_script → picture_areas → picture_areas → picture_areas → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → promo_video (failed) → promo_video → video_parts → video_parts → promo_video.

- **FAIL** · The task finished: it ended as "stopped"
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- **FAIL** · The video is saved for the editor: no saved video named like "presentation"
- pass · Designed scenes were checked before the final video
- **FAIL** · A landscape MP4 was made: no 1920×1080 file
- **FAIL** · A portrait MP4 was made: no 1080×1920 file
- **FAIL** · Every scene has a line that is said: 0 of 0 scenes say nothing
- **FAIL** · It has a voiceover and captions: voiceover or captions are off
- pass · A video sent back was changed before it was sent again
- a tool call failed · promo_video: Refused: The video wasn’t made: 2 designed scene(s) didn’t pass the check. Fix them (video_check shows the frames) and call promo_video again. Scene 1 (landscape) did not pass: 1 thing(s) to fix. - [fix] picture_too_small at 1.3 s, 2.3 s, 3.4 s: The screen capture “The product” (2880 × 1392) is draw

### fix-scene: Fix one scene of the presentation

Skipped: there is no saved presentation to fix (run "presentation" first).

### pricing: A pricing video that moves to each plan

Tools, in order: tools_find → tools_find → web_fetch → brand_get → page_capture → picture_areas → video_script → video_parts → video_parts → video_parts → video_parts → promo_video → promo_video → promo_video.

- **FAIL** · The task finished: it ended as "stopped"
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
- **FAIL** · A picture fills the frame and moves to at least two places: no image scene with "fill" and two "focus" stops

### bakery: A small company’s site becomes a promo video

Tools, in order: tools_find → brand_from_site → web_fetch → web_fetch → web_fetch → brand_save → page_capture → page_capture → video_script → picture_areas → picture_areas → video_parts → video_parts → video_parts → video_parts → video_parts → video_parts → promo_video (failed) → promo_video → promo_video.

- **FAIL** · The task finished: it ended as "stopped"
- pass · The script was shown before the video was made
- pass · The video was built from the approved script
- pass · One approval for the video: the script
- **FAIL** · The video is saved for the editor: no saved video named like "Ana"
- pass · Designed scenes were checked before the final video
- **FAIL** · A landscape MP4 was made: no 1920×1080 file
- **FAIL** · A portrait MP4 was made: no 1080×1920 file
- **FAIL** · Every scene has a line that is said: 0 of 0 scenes say nothing
- **FAIL** · It has a voiceover and captions: voiceover or captions are off
- pass · A video sent back was changed before it was sent again
- a tool call failed · promo_video: Refused: The video wasn’t made: 2 designed scene(s) didn’t pass the check. Fix them (video_check shows the frames) and call promo_video again. Scene 3 (landscape) did not pass: 1 thing(s) to fix. - [fix] not_repeatable at 3.0 s: The moment 3.0 s drew differently the second time (1.2% of the picture 
