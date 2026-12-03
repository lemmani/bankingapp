# Rebuilding the map data

Run from this folder (Python 3 with pyarrow, shapely, numpy, pillow):

1. Download Overture Maps extracts for the Freetown bounding box (release 2026-11-18.0):
   `python3 ov.py theme=places/type=place id,names,basic_category,geometry,bbox` and likewise for
   `theme=base/type=land`, `land_use`, `land_cover`, `water`, `infrastructure`,
   `theme=transportation/type=segment` and `theme=buildings/type=building`. Files land in `ov/`.
2. Download AWS Terrain Tiles (terrarium, zoom 14, x 7586–7593, y 7803–7808) into `tiles/{x}_{y}.png`.
3. `python3 build.py` writes terrain, buildings, roads and trees to `../data/`.
4. `python3 venues.py` writes venue outlines and clears buildings inside the stadium.
5. `python3 pack.py` converts the binary files to base64 `.txt` for hosting.

Map data © OpenStreetMap contributors via Overture Maps (ODbL). Elevation: AWS Terrain Tiles.
