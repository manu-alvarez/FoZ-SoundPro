#!/usr/bin/env python3
"""Private FoZ studio, same-origin API, no dependencies or cloud providers.
Serve behind Tailscale HTTPS; the listener never binds beyond loopback.
"""
import argparse
import concurrent.futures
import json
import logging
import os
import re
import threading
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

VOICES = ('kick','snare','clap','hihat_closed','hihat_open','bass808','rimshot','crash','ride','tom_low','tom_mid','cowbell','snap_trap','shaker','stab_dark','horn_slap')
GENRES = {'trap','boombap','drill','lofi','breakbeat','jungle','dnb'}
SCHEMA = {'type':'object','properties':{'bpm':{'type':'integer','minimum':60,'maximum':180},'swing':{'type':'integer','minimum':0,'maximum':50},'density':{'type':'integer','minimum':1,'maximum':3},'syncopation':{'type':'integer','minimum':0,'maximum':2}},'required':['bpm','swing','density','syncopation'],'additionalProperties':False}
BUSY = threading.BoundedSemaphore(1)
WEB = Path(__file__).resolve().parents[2] / 'web'
PROVIDERS = []
ORIGIN = ''

def call(base, path, payload=None, timeout=3):
    body = json.dumps(payload).encode() if payload is not None else None
    request = urllib.request.Request(base + path, data=body, headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read(65536))

def available(provider):
    try:
        return any(m['name']==provider[2] and not m.get('remote_model') for m in call(provider[1], '/api/tags')['models'])
    except (OSError, ValueError, KeyError):
        return False

def candidates():
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        return [p for p, ok in zip(PROVIDERS, pool.map(available, PROVIDERS)) if ok]

def normalize(raw, genre, provider):
    if not isinstance(raw,dict): raise ValueError('invalid plan')
    values = {}
    for key, low, high in [('bpm',60,180),('swing',0,50),('density',1,3),('syncopation',0,2)]:
        value = raw[key]
        if type(value) is not int or not low<=value<=high: raise ValueError('invalid plan value')
        values[key]=value
    # Deterministic rhythm synthesis from the model's compact production plan.
    tracks={v:[False]*16 for v in VOICES}
    bases={'trap':([0,8,14],[8]),'boombap':([0,6,8],[4,12]),'drill':([0,10],[8,12]),'lofi':([0,10],[4,12]),'breakbeat':([0,7,10],[4,12]),'jungle':([0,7,10],[4,12]),'dnb':([0,10],[4,12])}
    kick,snare=bases[genre]; kick=list(kick); snare=list(snare)
    if values['syncopation']>=1: kick.append(11)
    if values['syncopation']==2: kick.append(3); snare.append(15)
    for i in kick: tracks['kick'][i]=True; tracks['bass808'][i]=True
    for i in snare: tracks['snare'][i]=True
    if genre=='trap': tracks['clap'][8]=True
    for i in range(0,16,{1:4,2:2,3:1}[values['density']]): tracks['hihat_closed'][i]=True
    if values['density']>=2: tracks['hihat_open'][14]=True
    if values['density']==3: tracks['shaker'][3]=True; tracks['shaker'][11]=True
    return {'source':f'IA local {provider[0]} · {provider[2]} + secuenciador','genre':genre,'suggestedBpm':values['bpm'],'swing':values['swing']/100,'explanation':f"Plan musical interpretado por IA: densidad {values['density']}/3, síncopa {values['syncopation']}/2, swing {values['swing']} %. Patrón construido y editable en FoZ.",'tracks':tracks,'velocities':{v:[0.85 if i%4==0 else 0.72 for i in range(16)] for v in VOICES}}

def generate(prompt, genre, bpm):
    instructions = ('Interpreta las instrucciones de producción de un ritmo ORIGINAL y elige cuatro valores enteros. '
                    'Devuelve solo JSON con bpm (60-180), swing (0-50), density (1 sencillo, 2 medio, 3 intenso), '
                    'syncopation (0 recto, 1 quebrado, 2 muy sincopado). Sin texto ni otras claves. '
                    'El secuenciador FoZ construirá el ritmo; no se imitan canciones existentes.')
    for provider in candidates():
        try:
            reply = call(provider[1], '/api/chat', {'model':provider[2],'messages':[{'role':'system','content':instructions},{'role':'user','content':f'Estilo: {genre}, tempo actual: {bpm}. {prompt}'}], 'stream':False,'think':False,'format':SCHEMA,'keep_alive':0,'options':{'num_ctx':1024,'num_predict':128,'temperature':0.1}}, timeout=25)
            result = normalize(json.loads(reply['message']['content']),genre,provider)
            return result
        except (OSError, ValueError, KeyError, TypeError) as error:
            logging.warning('Provider %s failed: %s',provider[0],type(error).__name__)
    raise RuntimeError('No hay respuesta musical válida de la IA local.')

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(WEB),**kwargs)
    def log_message(self, fmt, *args):
        # Do not log prompts or query strings.
        logging.info('%s %s',self.command,urlsplit(self.path).path)
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','no-referrer')
        super().end_headers()
    def respond(self,status,payload,content_type='application/json'):
        blob = json.dumps(payload,ensure_ascii=False).encode() if content_type=='application/json' else payload.encode()
        self.send_response(status); self.send_header('Content-Type',content_type); self.send_header('Content-Length',str(len(blob))); self.send_header('Cache-Control','no-store'); self.end_headers(); self.wfile.write(blob)
    def do_GET(self):
        path = urlsplit(self.path).path
        if path=='/js/local-studio.js':
            return self.respond(200,'window.FOZ_PRIVATE_STUDIO = true;', 'application/javascript')
        if path=='/api/status':
            ready = candidates()
            if not ready:
                return self.respond(503,{'error':'IA local sin conexión'})
            return self.respond(200,{'bridgeVersion':'local-1','localModels':[{'name':'foz-local-auto'}],'providers':[p[0] for p in ready],'lmmsAvailable':False})
        if path.startswith('/api/'):
            return self.respond(404,{'error':'No disponible'})
        # No directory listings; only packaged frontend.
        return super().do_GET()
    def list_directory(self,path):
        self.send_error(404)
    def do_POST(self):
        if self.path!='/api/generate-pattern':
            return self.respond(404,{'error':'No disponible'})
        if self.headers.get('Origin')!=ORIGIN or self.headers.get('Content-Type','').split(';')[0]!='application/json':
            return self.respond(403,{'error':'Usa la aplicación privada FoZ.'})
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=4096: raise ValueError()
            data=json.loads(self.rfile.read(length))
            prompt=data.get('prompt',''); genre=data.get('genre',''); bpm=data.get('bpm',90)
            if not isinstance(prompt,str) or not 0<len(prompt.strip())<=600 or genre not in GENRES or type(bpm) is not int or not 30<=bpm<=300:
                raise ValueError()
        except (ValueError,TypeError,AttributeError):
            return self.respond(400,{'error':'Datos musicales inválidos'})
        if not BUSY.acquire(blocking=False):
            return self.respond(429,{'error':'Hay otra generación en curso.'})
        try:
            self.respond(200,generate(prompt,genre,bpm))
        except RuntimeError as err:
            self.respond(503,{'error':str(err)})
        finally:
            BUSY.release()

def main():
    global PROVIDERS,ORIGIN,WEB
    parser=argparse.ArgumentParser(); parser.add_argument('--port',type=int,default=8766); parser.add_argument('--origin',required=True); parser.add_argument('--web',type=Path,default=WEB); parser.add_argument('--provider',action='append',nargs=3,metavar=('LABEL','BASE_URL','MODEL'),required=True)
    args=parser.parse_args(); ORIGIN=args.origin; WEB=args.web.resolve(); PROVIDERS=args.provider
    if len(PROVIDERS)>2 or not (WEB/'index.html').is_file(): parser.error('Invalid configuration')
    logging.basicConfig(level=logging.INFO)
    ThreadingHTTPServer(('127.0.0.1',args.port),Handler).serve_forever()

if __name__=='__main__': main()
