# Image Gallery
Image gallery using astro.build and will be deployed to cloudflare

# Features
* admin page
* multiple user support (only 1 user for now, disable sign up)
* image upload
* folder structure to organize images
* image and folder renames
* image and folder downloads
* image and folder deletion
* access modifiers for images and folders (public, private)
* flatten urls, for instance, images in folders must not show the folder in the path
* Random but short image Ids (something like 10 random characters + digits)

# UI
similar to https://razetto.github.io/Neopets/

# Architecture

# Deployment Architecture
* Workers and pages for the HTML + backend
* R2 Object storage to store images
* D1 SQL DB for all the data.
    * Image info
        * owner
        * path id
        * R2 storage id
        * etc...
    * users, roles, password (not in plain text duh) etc..
    * folders