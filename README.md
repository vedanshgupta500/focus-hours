# Focus Hours

Focus Hours blocks Instagram and Monkeytype in Chrome during an editable daily schedule. It starts at 9:00 a.m. and switches off at 9:00 p.m. by default, using your computer’s local time.

## Install

1. Clone this repository or choose **Code → Download ZIP** on GitHub and unzip it.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Open Chrome’s Extensions menu and pin **Focus Hours**. Keep the extension folder in place while it is installed.

To update an unpacked copy, replace the files in its existing folder, then click **Reload** on the Focus Hours card at `chrome://extensions`.

## Use

- Open **Focus Hours** in the toolbar to edit the daily schedule. **Pause until next start** takes a break and resumes at the next scheduled start. **Focus for 1 hour** starts an extra work session. **Use schedule** clears a manual override.
- To test Monkeytype, check that the popup says **Focus on**. Outside the schedule you can choose **Focus for 1 hour**.
- Open YouTube and search for a specific learning goal, such as `how to build a React project` or `Python API tutorial`. Add work topics in the popup to allow queries such as `React` or `linear algebra` on their own. Check **Require a work topic in every search** for stricter filtering.
- During focus, choose videos from the filtered results in the same tab. The YouTube home feed, Shorts, recommendations, and unapproved direct video links are hidden or blocked.

The YouTube filter uses the words in your search, titles, and optional work topics. It can miss a useful video or let a distracting one through. Settings stay in your Chrome profile, and there is no external classification service. Searches still go to YouTube. The extension works in the Chrome profile where it is installed.
