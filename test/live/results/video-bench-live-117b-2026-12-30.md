# Video benchmark (live-117b), 2026-12-30

A real model made these. Spent $0.10 of at most $0.35.

Each run is judged by its files, its saved video and what was asked. The nine areas of the baseline (speed and cost, the file, brand, editing, layout, showing the product, motion, captions, music and sound) are scored by eye from the frames beside the videos.

## openai/gpt-6-luna

**3 of 4 runs passed**, $0.096, 17 min, 61 model steps, 1008k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | pass | 13/13 | 23 | $0.016 | 529s | brand_from_site, brand_save, page_capture, video_script, page_capture, page_capture | 1920×1080 42s, 1080×1920 42s |
| fix-scene | pass | 7/7 | 4 | $0.009 | 36s | nothing | none |
| pricing | fail | 12/13 | 18 | $0.036 | 169s | page_capture, page_capture, page_capture, page_capture, page_walk, page_capture, video_script | 1920×1080 26s |
| bakery | pass | 13/13 | 16 | $0.036 | 306s | brand_from_site, brand_save, page_capture, page_capture, video_script | 1920×1080 30s, 1080×1920 30s |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: past_tasks → tools_find → brand_get → brand_from_site → brand_save → page_capture → video_script → promo_video (failed) → tools_find → video_parts → tools_find → picture_areas → video_parts → video_parts → video_parts → video_parts → promo_video → page_capture → picture_areas → promo_video (failed) → page_capture → promo_video (failed) → picture_areas → promo_video (failed) → promo_video.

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
- a tool call failed · promo_video: Refused: The video wasn’t made: 3 designed scene(s) didn’t pass the check. Fix them (video_check shows the frames) and call promo_video again. Scene 3 (portrait) did not pass: 1 thing(s) to fix. - [fix] picture_too_small at 2.2 s, 3.6 s, 5.4 s: The screen capture “The product” (2880 × 1392) is drawn
- a tool call failed · promo_video: The tool failed: ENOENT: no such file or directory, stat 'C:\Users\dniss\AppData\Local\Temp\titan117-video-work-fBEAY6\marketing\titan117-brand\shots\home-your-ai-team-on-your-laptop-desktop.png'
- a tool call failed · promo_video: Refused: The video wasn’t made: 1 designed scene(s) didn’t pass the check. Fix them (video_check shows the frames) and call promo_video again. Scene 7 (portrait) did not pass: 1 thing(s) to fix. - [fix] picture_too_small at 2.1 s, 3.5 s, 5.3 s: The screen capture “The product” (844 × 1392) is drawn 
- a tool call failed · promo_video: Refused: The video wasn’t made: 1 designed scene(s) didn’t pass the check. Fix them (video_check shows the frames) and call promo_video again. Scene 7 (portrait) did not pass: 2 thing(s) to fix. - [fix] text_covered at 5.3 s: “Local models free” (span) is hidden behind div.tip, which is drawn on top

It said: Done. I read the home, agents, and pricing pages and saved the Titan117 brand kit. The 42-second presentation video is ready in **landscape** and **portrait**, with Sarah’s voiceover and captions. The MP4s and caption files are in `videos/`. You can also open **Titan117 presentation** on the Marketi

### fix-scene: Fix one scene of the presentation

Tools, in order: tools_find → video_check → video_fix_propose.

- pass · The task finished
- pass · The agent handed back a changed scene
- pass · The change is the one asked for
- pass · What is said and its length were kept
- pass · The saved video was not touched
- pass · No video was made again
- pass · Nothing was asked

It said: Changed scene 1’s heading to **“Meet your AI team”** and left everything else unchanged. The revised scene passed checks in landscape and portrait; choose it in the editor to apply it.

### pricing: A pricing video that moves to each plan

Tools, in order: past_tasks → tools_find → brand_get → page_capture (failed) → page_capture → tools_find → page_capture → read_site → page_capture → page_walk (failed) → page_capture → picture_areas → video_script → video_parts → picture_areas → promo_video → promo_video.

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
- **FAIL** · A picture fills the frame and moves to at least two places: no image scene with "fill" and two "focus" stops
- a tool call failed · page_capture: Nothing on http://127.0.0.1:62495/pricing says “pricing plans / plan names and pricing cards”. Its sections: One app, every kind of work · Simple pricing, local is free · Questions.
- a tool call failed · page_walk: Refused: A walk needs at least one click, hover or thing typed.

It said: **Titan117 pricing** is ready: [landscape video](videos/titan117-pricing-landscape.mp4), with Sarah’s voiceover and captions ([VTT](videos/titan117-pricing-landscape.vtt) · [SRT](videos/titan117-pricing-landscape.srt)). It names Starter, Pro, and Team, and shows the pricing section of the page rathe

### bakery: A small company’s site becomes a promo video

Tools, in order: past_tasks → tools_find → brand_get → brand_from_site → brand_save → page_capture → page_capture (failed) → video_script → tools_find → picture_areas → tools_find → promo_video → promo_video (failed) → promo_video (failed) → promo_video (failed) → promo_video.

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
- a tool call failed · page_capture: Nothing on http://127.0.0.1:62496/about says “A family bakery since 2012.”. Its sections: A family bakery since 2012.
- a tool call failed · promo_video: Refused: Part "cta-close": "button" is 21 characters; it is at most 20, or it won’t fit. Say it shorter.
- a tool call failed · promo_video: Refused: Part "word-swap": "words": “nearby flour” is 12 characters; a line there is at most 10, or it won’t fit. Say it shorter.
- a tool call failed · promo_video: Refused: Part "word-swap": "words": “fresh bread” is 11 characters; a line there is at most 10, or it won’t fit. Say it shorter.

It said: **Ana’s Bakery promo** is ready in landscape and portrait. Both versions are 30 seconds, with Sarah’s voiceover and captions: - `videos/ana-s-bakery-promo-landscape.mp4` - `videos/ana-s-bakery-promo-portrait.mp4` I read the home, order and about pages and saved Ana’s Bakery’s brand kit. The caption 
