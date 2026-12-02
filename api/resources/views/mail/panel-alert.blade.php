@component('mail::message')
# {{ \App\Support\MarkdownText::escape($alertTitle) }}

{{ \App\Support\MarkdownText::escape($alertBody) }}

@component('mail::button', ['url' => url('/admin')])
Abrir o painel
@endcomponent
@endcomponent
