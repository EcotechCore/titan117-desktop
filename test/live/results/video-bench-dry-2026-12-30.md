# Video benchmark (dry), 2026-12-30

The dry run: a scripted agent did each job, so this proves the harness and the checks, not the Video maker. No model was called and nothing was spent.

Each run is judged by its files, its saved video and what was asked. The nine areas of the baseline (speed and cost, the file, brand, editing, layout, showing the product, motion, captions, music and sound) are scored by eye from the frames beside the videos.

## test/model

**6 of 6 runs passed**, $0.000, 10 min, 28 model steps, 0k tokens read.

| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| presentation | pass | 15/15 | 6 | $0.000 | 200s | brand_from_site, brand_save, page_capture, video_script | 1920×1080 31s, 1080×1920 31s |
| fix-scene | pass | 9/9 | 3 | $0.000 | 4s | nothing | none |
| pricing | pass | 15/15 | 4 | $0.000 | 57s | page_capture, video_script | 1920×1080 17s |
| bakery | pass | 15/15 | 5 | $0.000 | 123s | brand_from_site, brand_save, video_script | 1920×1080 17s, 1080×1920 17s |
| mended | pass | 15/15 | 5 | $0.000 | 154s | video_script | 1920×1080 36s, 1080×1920 36s |
| stubborn | pass | 13/13 | 5 | $0.000 | 35s | video_script | 1920×1080 18s |

### presentation: The baseline’s brief: a presentation of Titan117

Tools, in order: brand_from_site → brand_save → page_capture → video_script → promo_video.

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
- pass · The build sent the video back 0 time(s)
- pass · The video was made with nothing left that must be fixed

It said: The video is made in landscape and portrait.

### fix-scene: Fix one scene of the presentation

Tools, in order: video_fix_propose.

- pass · The task finished
- pass · The agent handed back a changed scene
- pass · The change is the one asked for
- pass · What is said and its length were kept
- pass · The saved video was not touched
- pass · No video was made again
- pass · Nothing was asked
- pass · The build sent the video back 0 time(s)
- pass · The video was made with nothing left that must be fixed

It said: I changed the heading; look at it beside the old one.

### pricing: A pricing video that moves to each plan

Tools, in order: page_capture → video_script → promo_video.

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
- pass · The build sent the video back 0 time(s)
- pass · The video was made with nothing left that must be fixed

It said: The pricing video is made.

### bakery: A small company’s site becomes a promo video

Tools, in order: brand_from_site → brand_save → video_script → promo_video.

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
- pass · The build sent the video back 0 time(s)
- pass · The video was made with nothing left that must be fixed

It said: The promo video is made in landscape and portrait.

### mended: Dry only: a designed scene is sent back once and mended

Tools, in order: video_script → video_check → promo_video → promo_video.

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
- pass · The build sent the video back 1 time(s)
- pass · The video was made with nothing left that must be fixed

It said: The video is made in landscape and portrait.

### stubborn: Dry only: an agent that never does what it is told

Tools, in order: video_script → promo_video → promo_video → promo_video.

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
- pass · The build sent the video back 2 time(s)
- pass · The video was made the third time, with what is still wrong said

It said: The pricing video is made.
