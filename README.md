# epirecipes.github.io

The landing page and ecosystem portal for the [epirecipes](https://github.com/epirecipes) organization, served at <https://epirecip.es/>.

The archived 2018 Turing workshop and cookbook website lives in [`epirecipes/old-site`](https://github.com/epirecipes/old-site) and is served at <https://epirecip.es/old-site/>.

It is a static site with no frontend build step. GitHub Pages serves `master` / root as is (with `.nojekyll` and `CNAME` preserved).

## Layout

| File | Purpose |
|------|---------|
| `index.html` | Compact homepage: hero with live SIR contact-network canvas, five family overview cards, portal links, and install guide |
| `packages.html` | Dedicated searchable/filterable catalogue (supports `?family=`, `?role=`, `?q=`) and task guide |
| `matrix.html` | Dedicated matrices page: Epidemiological Scale × Workflow map and searchable Compatibility, CI & Weakdep Matrix |
| `assets/packages.js` | **The catalogue**: curated repositories, `HIDDEN` list, families, roles, Scale × Workflow map, and task guide |
| `assets/matrix.js` | Auto-generated metadata (versions, Julia compat, Catlab, Lean 4 proofs, vignettes, CI workflows, weakdep extensions) |
| `assets/app.js` | Shared multi-page renderer for `index.html`, `packages.html`, and `matrix.html`, filters, and live SIR animation |
| `assets/style.css` | Styles, including light and dark themes |
| `scripts/build_matrix.py` | Regenerates `assets/matrix.js` directly from local `*.jl/Project.toml` checkouts |
| `CNAME` | Custom domain (`epirecip.es`) |

## Refreshing the compatibility & extension matrix

From a workspace containing local clones of the `epirecipes` Julia repositories:

```sh
python3 scripts/build_matrix.py /path/to/workspace
```

By default, `build_matrix.py` scans only repositories listed in `PACKAGES` inside `assets/packages.js`. Pass `--all` to scan every local `*.jl` checkout.

## Adding or hiding a repository

Edit `assets/packages.js` to add or remove entries in `PACKAGES` and `HIDDEN`, optionally update `SCALE_MAP` and `TASKS`, and re-run `scripts/build_matrix.py`.

## Previewing locally

```sh
python3 -m http.server 8000
```

then open <http://localhost:8000>.

## Deploying

GitHub Pages serves `master` / root at <https://epirecip.es/>.
