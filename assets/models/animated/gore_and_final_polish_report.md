# Hold Still — gore kills and final polish
All 30 gore kills and their paired survivor clips are complete. No concepts were dropped.

| # | Character | Monster clip | Survivor clip | Duration | Gore-off fallback |
|---|---|---|---|---:|---|
| 1 | Hollow | Gore Kill 1 Heart Rip | Surv Gore Heart Rip | 6.50 s | Kill 1 Through the ribs |
| 2 | Hollow | Gore Kill 2 Spine Snap | Surv Gore Spine Snap | 6.79 s | Kill 3 Last beat |
| 3 | Taxidermist | Gore Kill 1 Arm Sever | Surv Gore Arm Sever | 7.00 s | Kill 1 A good specimen |
| 4 | Taxidermist | Gore Kill 2 Rib Saw | Surv Gore Rib Saw | 7.21 s | Kill 3 On the table |
| 5 | Crawler | Gore Kill 1 Jaw Rip | Surv Gore Jaw Rip | 6.21 s | Kill 1 Pinned |
| 6 | Crawler | Gore Kill 2 Leg Tear | Surv Gore Leg Tear | 6.58 s | Kill 3 Face to face |
| 7 | Grinner | Gore Kill 1 Cheek Carve | Surv Gore Cheek Carve | 6.79 s | Kill 2 Smile |
| 8 | Grinner | Gore Kill 2 Bone Laugh | Surv Gore Bone Laugh | 7.00 s | Kill 3 Funny |
| 9 | Tally | Gore Kill 1 Lung Pull | Surv Gore Lung Pull | 7.00 s | Kill 2 Borrowed air |
| 10 | Tally | Gore Kill 2 Rib Count | Surv Gore Rib Count | 7.21 s | Kill 1 Counting your breaths |
| 11 | Collector | Gore Kill 1 Hand Harvest | Surv Gore Hand Harvest | 6.58 s | Kill 1 Into the sack |
| 12 | Collector | Gore Kill 2 Head Bag | Surv Gore Head Bag | 7.00 s | Kill 3 Dragged away |
| 13 | Watcher | Gore Kill 1 Eye Pluck | Surv Gore Eye Pluck | 6.58 s | Kill 2 Look at me |
| 14 | Watcher | Gore Kill 2 Neck Twist | Surv Gore Neck Twist | 6.42 s | Kill 3 Under the hair |
| 15 | Mimic | Gore Kill 1 Face Peel | Surv Gore Face Peel | 6.79 s | Kill 3 Taking your face |
| 16 | Mimic | Gore Kill 2 Chest Burst | Surv Gore Chest Burst | 6.42 s | Kill 1 Just a teammate |
| 17 | Faceless | Gore Kill 1 Arm Wrench | Surv Gore Arm Wrench | 6.42 s | Kill 2 Tear |
| 18 | Faceless | Gore Kill 2 Skull Crush | Surv Gore Skull Crush | 6.21 s | Kill 3 Smothered |
| 19 | Tenant | Gore Kill 1 Key Gouge | Surv Gore Key Gouge | 6.79 s | Kill 1 Turn the key |
| 20 | Tenant | Gore Kill 2 Arm Slam | Surv Gore Arm Slam | 6.58 s | Kill 3 Evicted |
| 21 | Lullaby | Gore Kill 1 Pirouette Sever | Surv Gore Pirouette Sever | 6.79 s | Kill 1 Last dance |
| 22 | Lullaby | Gore Kill 2 Wind-Up Spine | Surv Gore Wind-Up Spine | 7.00 s | Kill 3 Overwound |
| 23 | Hunger | Gore Kill 1 Tug Of War | Surv Gore Tug Of War | 6.79 s | Kill 1 Reeled in |
| 24 | Hunger | Gore Kill 2 Half Swallow | Surv Gore Half Swallow | 7.21 s | Kill 2 Standing in it |
| 25 | Moth | Gore Kill 1 Drop Splat | Surv Gore Drop Splat | 7.21 s | Kill 2 Carried up |
| 26 | Still One | Gore Kill 1 Head Bite | Surv Gore Head Bite | 6.58 s | Kill 1 It opens |
| 27 | Hostess | Gore Kill 1 Neatly Folded | Surv Gore Neatly Folded | 6.79 s | Kill 2 Everything in its place |
| 28 | Puppeteer | Gore Kill 1 String Sever | Surv Gore String Sever | 6.79 s | Kill 1 Strung up |
| 29 | Swarm | Gore Kill 1 Flesh Strip | Surv Gore Flesh Strip | 7.00 s | Kill 2 All of them at once |
| 30 | Second Shadow | Gore Kill 1 Shadow Bisect | Surv Gore Shadow Bisect | 6.79 s | Kill 2 Pulled into the floor |

## Files

- Monster clips: /workspace/horror/cascadeur-out/final/<Character>.glb
- Survivor clips: /workspace/horror/cascadeur-out/final/coop/Survivor gore kills.glb
- Mapping: /workspace/horror/cascadeur-out/final/coop/gore_mapping.json
- Props: /workspace/horror/cascadeur-out/final/gore-props/ — BloodDecal_Pool.glb, BloodSpray_Burst.glb, Prop_Bone.glb, Prop_Eye.glb, Prop_Heart.glb, Prop_Lungs.glb, Prop_Ribs.glb, Prop_Spine.glb, Survivor_Gore_ArmL.glb, Survivor_Gore_ArmR.glb, Survivor_Gore_Face.glb, Survivor_Gore_ForeL.glb, Survivor_Gore_HandR.glb, Survivor_Gore_Head.glb, Survivor_Gore_LegL.glb, Survivor_Gore_ShinL.glb, Survivor_Gore_Stump.glb, Survivor_Gore_TorsoOpen.glb
- Contact sheets: /workspace/horror/cascadeur-out/sheets/gore/ (30 sheets)
- Audit: /workspace/horror/cascadeur-out/audits/final_after_gore_and_polish.json
- Backups: /workspace/horror/cascadeur-out/backup/final_before_gore/ and /workspace/horror/cascadeur-out/backup/final_before_final_polish/

## Audit

275 clips in the 25 character/patch files: {'CLEAN': 268, 'LOW': 6, 'MEDIUM': 1}. Before the gore stage: 209 clean, 10 medium, 26 low. All 30 new gore kills are clean. Validation found no errors.

Remaining flags:
- Collector / Snatch: LOW 13 — pop(rot=34deg,pos=24cm)
- Crawler / Pounce: LOW 13 — floating(52%_frames)
- Faceless / Attack: LOW 8 — pop(rot=36deg,pos=18cm)
- Hollow / Kill 2 Hold still: LOW 8 — foot_slide(max=1.9cm/f,tot=6cm)
- Lullaby / Kill 3 Overwound: MEDIUM 25 — pop(rot=80deg,pos=41cm)
- Mimic / Kill 2 Around the corner of you: LOW 9 — floating(37%_frames)
- Taxidermist / Attack: LOW 11 — pop(rot=24deg,pos=22cm)

## Notes

- Cascadeur was still using about 12.1 GB and did not execute a read-only probe. All 30 gore monster clips, all 30 paired survivor clips, and the final polish pass skipped Cascadeur and were completed on the box. Existing Cascadeur tabs and source FBX/.casc files were not changed.
- Hunger Half Swallow: the survivor stands inside the mouth with its legs covered by the mouth, rather than sinking through the floor.
- In some first-person views the camera is moved away from the victim’s eyes to avoid clipping or an obstructed view.
- Crawler Pounce retains an intentional jump, which the audit flags as floating.
- The nine colour variants were updated.
- The game toggle itself was not changed; these are the animation assets and mapping.
- No git push and no messages were sent.
