"""Minimal Django settings for the Rowdy Social Python service.
Run: pip install django && django-admin startproject config . then add
"rowdy_feed" to INSTALLED_APPS and include rowdy_feed.urls. Secrets via env."""
import os
SECRET_KEY=os.environ.get("DJANGO_SECRET_KEY","dev-only-change-me")
DEBUG=os.environ.get("DJANGO_DEBUG","1")=="1"
ALLOWED_HOSTS=["*"]
INSTALLED_APPS=["django.contrib.contenttypes","django.contrib.auth","rowdy_feed"]
DATABASES={"default":{"ENGINE":"django.db.backends.sqlite3","NAME":"db.sqlite3"}}
ROOT_URLCONF="rowdy_feed.urls"
USE_TZ=True
