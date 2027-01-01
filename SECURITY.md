# Security

## Report a problem

Please report it privately, and not in a public issue. On GitHub, open the **Security** tab and choose **Report a vulnerability**. Say which version you used, and how to make it happen.

Fixes go into the newest version. This is a small project, so there's no promised time for an answer.

## What counts

- Data, names or settings that run a script, load something from another site or change the page outside the charts.
- An exported file that runs something when it's opened, such as a formula in a CSV file.
- A small file or table that freezes the page.
- A count that `hide` was asked to hide, and that one chart or table still shows.

## What to know

Scrutable runs in the page and sends nothing anywhere. Everyone who can open a page can read every row sent to it, so filter or add up private data before it gets there. `hide` helps with presentation, and doesn't protect the data underneath.
