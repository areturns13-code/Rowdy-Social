"""Django models (run inside a Django project; see settings.py)."""
try:
    from django.db import models
except ImportError:  # allows logic tests without Django installed
    models=None
if models:
    class Post(models.Model):
        MODE=[("kids","Kids Safe"),("adult","Adult")]
        mode=models.CharField(max_length=8,choices=MODE,db_index=True)
        author=models.CharField(max_length=40,db_index=True)
        text=models.CharField(max_length=500,blank=True)
        photo_url=models.URLField(blank=True)
        created_at=models.DateTimeField(auto_now_add=True,db_index=True)
        class Meta: ordering=["-created_at"]
    class Story(models.Model):
        mode=models.CharField(max_length=8,db_index=True)
        author=models.CharField(max_length=40)
        caption=models.CharField(max_length=120,blank=True)
        created_at=models.DateTimeField(auto_now_add=True)
        expires_at=models.DateTimeField(db_index=True)  # stories live 24h
