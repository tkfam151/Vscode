# Dice (iPad / iPhone)

A small offline dice roller in ClassCode colours (1 or 2 dice) for the gamebook on the Kyushu trip.
It is built as an **unsigned** `Dice.ipa` by `.github/workflows/dice-ios.yml` on a macOS runner,
and published as a GitHub release (tag `dice-v<version>`, never marked "latest",
so the ClassCode app's `releases/latest` link is untouched).

Install: open the release's `Dice.ipa` on the iPad, share it to SideStore
(or import it in LiveContainer), and SideStore signs it with your own Apple ID.

To publish a new build, raise `dice-ios/version.txt`.
