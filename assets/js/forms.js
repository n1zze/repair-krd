/*
 * Единый обработчик заявок для страниц сайта.
 *
 * Куда уходит заявка (в порядке приоритета):
 *   1. атрибут data-endpoint на самой форме;
 *   2. window.REPAIR_FORM_ENDPOINT;
 *   3. FormSubmit AJAX (https://formsubmit.co/ajax/<email>).
 *
 * Заявки приходят на почту, указанную в DEFAULT_ENDPOINT.
 * При первой отправке FormSubmit присылает письмо для подтверждения адреса —
 * после подтверждения заявки начинают доставляться.
 *
 * Если отправка не удалась (сервис недоступен, таймаут и т.п.),
 * пользователь видит ошибку и ссылку на WhatsApp с уже заполненным
 * текстом заявки.
 */
(function ($) {
    'use strict';

    var DEFAULT_ENDPOINT = 'https://formsubmit.co/ajax/an_lop@mail.ru';
    var DEFAULT_THANKS = '/spasibo/';
    var PHONE_MASK = '+7(999)999-99-99';
    var PHONE_DIGITS = 11;
    var REQUEST_TIMEOUT = 12000;
    var REDIRECT_DELAY = 400;
    var WHATSAPP_PHONE = '79180823018';
    var WHATSAPP_TEXT_LIMIT = 1800;

    var TEXT = {
        sending: 'Отправка...',
        badPhone: 'Введите номер телефона полностью',
        failed: 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам.',
        whatsapp: 'Отправить заявку в WhatsApp'
    };

    var FIELD_LABELS = {
        form: 'Форма',
        name: 'Имя',
        phone: 'Телефон',
        email: 'E-mail',
        city: 'Город',
        call_back_time: 'Время звонка',
        message: 'Сообщение',
        description: 'Описание',
        service_name: 'Услуга',
        product_name: 'Товар',
        promotion_name: 'Акция',
        review_stars: 'Оценка',
        social: 'Связь с менеджером',
        order: 'Заказ',
        resume_file: 'Резюме',
        file_9: 'Файл',
        repair_type: 'Тип ремонта',
        property_type: 'Тип объекта',
        area: 'Площадь',
        condition: 'Состояние помещения',
        'extras[]': 'Дополнительные работы',
        extras: 'Дополнительные работы',
        materials: 'Материалы',
        timeline: 'Срок начала работ',
        design: 'Дизайн-проект',
        estimate: 'Предварительная стоимость',
        quiz_summary: 'Ответы квиза'
    };

    var SKIP_FIELDS = {
        action: true,
        agreement: true,
        form: true,
        url: true,
        total: true,
        'question-inputs__8': true,
        quiz_summary: true
    };

    function endpointFor($form) {
        return $form.data('endpoint') || window.REPAIR_FORM_ENDPOINT || DEFAULT_ENDPOINT;
    }

    function isFormSubmitEndpoint(endpoint) {
        return /formsubmit\.co\/ajax\//i.test(String(endpoint || ''));
    }

    function siteRootPath() {
        var scripts = document.getElementsByTagName('script');
        var marker = 'assets/js/forms.js';

        for (var i = scripts.length - 1; i >= 0; i--) {
            var src = scripts[i].getAttribute('src') || '';
            if (src.indexOf(marker) === -1) {
                continue;
            }
            var link = document.createElement('a');
            link.href = src;
            var index = link.pathname.indexOf('/' + marker);
            if (index !== -1) {
                return link.pathname.slice(0, index);
            }
        }
        return '';
    }

    function thanksUrl($form) {
        var thanks = $form.data('thanks') || DEFAULT_THANKS;
        if (typeof thanks !== 'string' || thanks.charAt(0) !== '/') {
            return thanks;
        }
        // На GitHub Pages сайт живёт в подкаталоге (/repair-krd/),
        // поэтому корневые ссылки вида /spasibo/ нужно дополнить префиксом.
        return siteRootPath() + thanks;
    }

    function digitCount(value) {
        return String(value || '').replace(/\D/g, '').length;
    }

    function errorBox($form) {
        var $box = $form.find('.form-error').first();
        if (!$box.length) {
            $box = $('<p class="form-error" role="alert"></p>').appendTo($form);
        }
        return $box;
    }

    function showError($form, message) {
        errorBox($form).empty().text(message).addClass('is-visible');
    }

    function clearError($form) {
        $form.find('.form-error').removeClass('is-visible').empty();
    }

    function fieldLabel(name) {
        if (FIELD_LABELS[name]) {
            return FIELD_LABELS[name];
        }
        if (name.indexOf('quetion_') === 0) {
            return 'Ответ ' + name.slice(8).replace(/\[\]$/, '');
        }
        if (name.indexOf('question_') === 0) {
            return 'Ответ ' + name.slice(9).replace(/\[\]$/, '');
        }
        return name;
    }

    function buildWhatsAppText(form) {
        var data = new FormData(form);
        var lines = [];
        var formName = data.get('form');

        data.forEach(function (value, key) {
            if (SKIP_FIELDS[key] || key.indexOf('_') === 0 || key.indexOf('title_') === 0) {
                return;
            }
            if (value instanceof File) {
                if (!value.name) {
                    return;
                }
                lines.push(fieldLabel(key) + ': ' + value.name);
                return;
            }
            var text = String(value || '').trim();
            if (!text) {
                return;
            }
            lines.push(fieldLabel(key) + ': ' + text);
        });

        var body = 'Заявка с сайта' + (formName ? ' — ' + String(formName).trim() : '');
        if (lines.length) {
            body += '\n' + lines.join('\n');
        }
        body += '\nСтраница: ' + document.location.href;
        if (body.length > WHATSAPP_TEXT_LIMIT) {
            body = body.slice(0, WHATSAPP_TEXT_LIMIT - 1) + '…';
        }
        return body;
    }

    function showFailure($form, message, formElement) {
        var $box = errorBox($form);
        var href = 'https://wa.me/' + WHATSAPP_PHONE + '?text=' + encodeURIComponent(buildWhatsAppText(formElement));

        $box.empty();
        $('<span></span>').text(message).appendTo($box);
        $('<br>').appendTo($box);
        $('<a class="form-error__link" target="_blank" rel="noopener"></a>')
            .attr('href', href)
            .text(TEXT.whatsapp)
            .appendTo($box);
        $box.addClass('is-visible');
    }

    function setBusy($btn, busy) {
        if (!$btn.length) {
            return;
        }
        if (busy) {
            if (typeof $btn.data('form-original-html') === 'undefined') {
                $btn.data('form-original-html', $btn.html());
            }
            $btn.prop('disabled', true).text(TEXT.sending);
        } else {
            var original = $btn.data('form-original-html');
            $btn.prop('disabled', false);
            if (typeof original !== 'undefined') {
                $btn.html(original);
            }
        }
    }

    function redirectTo($form) {
        window.location.href = thanksUrl($form);
    }

    function downloadFile(url) {
        if (!url) {
            return;
        }
        var link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', '');
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    function markPhoneInvalid($input) {
        $input.addClass('validate_error');
        window.setTimeout(function () {
            $input.removeClass('validate_error');
        }, 2000);
    }

    function buildFormData(form, endpoint) {
        var source = new FormData(form);
        var data = new FormData();
        var entries = [];

        source.forEach(function (value, key) {
            if (typeof File !== 'undefined' && value instanceof File && !value.name && value.size === 0) {
                return;
            }
            entries.push([key, value]);
        });
        entries.forEach(function (entry) {
            data.append(entry[0], entry[1]);
        });

        data.append('url', document.location.href);

        if (isFormSubmitEndpoint(endpoint)) {
            var formName = data.get('form');
            if (!data.has('_subject')) {
                data.append('_subject', formName ? 'Заявка с сайта: ' + formName : 'Заявка с сайта');
            }
            if (!data.has('_captcha')) {
                data.append('_captcha', 'false');
            }
            if (!data.has('_template')) {
                data.append('_template', 'table');
            }
            if (!data.has('_honey')) {
                data.append('_honey', '');
            }
            if (!data.has('_url')) {
                data.append('_url', document.location.href);
            }
            var email = data.get('email');
            if (email && !data.has('_replyto')) {
                data.append('_replyto', email);
            }
        }

        return data;
    }

    function responseFailed(response) {
        if (!response) {
            return false;
        }
        if (typeof response === 'string') {
            try {
                response = JSON.parse(response);
            } catch (e) {
                return false;
            }
        }
        if (typeof response === 'object' && typeof response.success !== 'undefined') {
            return response.success === false || String(response.success).toLowerCase() === 'false';
        }
        return false;
    }

    $(function () {
        if ($.fn.mask) {
            $('[phoneMask_JS]').mask(PHONE_MASK);
        }
    });

    $(document).on('submit', 'form', function (e) {
        e.preventDefault();

        var form = this;
        var $form = $(form);
        var $phone = $form.find('input[name="phone"]').first();
        var endpoint = endpointFor($form);
        var $btn = $form.find('.form-btn').first();

        clearError($form);

        if ($phone.length && digitCount($phone.val()) < PHONE_DIGITS) {
            markPhoneInvalid($phone);
            showError($form, TEXT.badPhone);
            return;
        }

        var formData = buildFormData(form, endpoint);

        setBusy($btn, true);

        function handleFailure(status) {
            setBusy($btn, false);
            if ($phone.length) {
                markPhoneInvalid($phone);
            }
            showFailure($form, TEXT.failed, form);
            if (window.console && console.warn) {
                console.warn('[forms] POST ' + endpoint + ' failed: ' + status +
                    '. Проверьте адрес обработчика в data-endpoint или window.REPAIR_FORM_ENDPOINT.');
            }
        }

        $.ajax({
            url: endpoint,
            data: formData,
            processData: false,
            contentType: false,
            type: 'POST',
            timeout: REQUEST_TIMEOUT,
            dataType: 'json'
        }).done(function (response) {
            if (responseFailed(response)) {
                handleFailure((response && response.message) || 'rejected');
                return;
            }
            setBusy($btn, false);
            if ($form.data('file')) {
                downloadFile($form.data('file'));
                window.setTimeout(function () {
                    redirectTo($form);
                }, REDIRECT_DELAY);
                return;
            }
            redirectTo($form);
        }).fail(function (xhr, status) {
            handleFailure((xhr && xhr.status) || status);
        });
    });

    $(document).on('input change', 'form input, form select, form textarea', function () {
        var $form = $(this).closest('form');
        $(this).removeClass('validate_error');
        clearError($form);
    });
}(jQuery));
