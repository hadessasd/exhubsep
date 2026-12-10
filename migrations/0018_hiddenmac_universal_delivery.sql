-- Point all software delivery scopes to the latest HiddenMac Google Drive build + setup instructions.
UPDATE delivery_assets
SET
  file_url = 'https://drive.google.com/file/d/1nBSvFrl65NTk_xiwSIZ8zFz13c-xcr5U/view?usp=sharing',
  external_url = 'https://drive.google.com/file/d/1nBSvFrl65NTk_xiwSIZ8zFz13c-xcr5U/view?usp=sharing',
  file_data = NULL,
  file_name = 'HiddenMac.zip',
  file_mime = NULL,
  message = 'Download HiddenMac below, unzip it, and enter your auth key.',
  instructions = E'Unzip it and Run the HiddenMac App inside\n\n1. If it says that it cannot verify the app is free of malware do the following :\n\ngo to settings > privacy&security\n\nscroll ALL the way down and click on allow anyways\n\n2. if it says that the app CANNOT be opened then open Terminal and just paste the following command\n\nmake sure the HiddenMac app is named HiddenMac (not HiddenMac 1 or 2) just HiddenMac\n\nthen paste this :',
  steps = 'A=$(find /Applications ~/Desktop ~/Downloads -maxdepth 3 -name HiddenMac.app -type d 2>/dev/null | head -n1); [ -n "$A" ] && { xattr -cr "$A"; chmod -R +x "$A/Contents/MacOS" "$A/Contents/Resources/tools" "$A/Contents/Resources/scripts" 2>/dev/null; open "$A"; }',
  updated_at = now();
