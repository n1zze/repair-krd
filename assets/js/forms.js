/*
 * Единый обработчик заявок для страниц сайта.
 *
 * Куда уходит заявка (в порядке приоритета):
 *   1. атрибут data-endpoint на самой форме;
 *   2. window.REPAIR_FORM_ENDPOINT;
 *   3. '/api/form-handler.php'.
 *
 * В этой копии сайта серверного обработчика нет: запрос вернёт 404.
 * В этом случае пользователь видит понятное сообщение об ошибке,
 * кнопка возвращается в исходное состояние, а страница «Спасибо»
 * не открывается. Чтобы подключить реальную отправку, достаточно
 * задать endpoint — больше код менять не нужно.
 */
(function ($) {
    'use strict';

    var DEFAULT_ENDPOINT = '/api/form-handler.php';
    var DEFAULT_THANKS = '/spasibo/';
    var PHONE_MASK = '+7(999)999-99-99';
    var PHONE_DIGITS = 11;
    var REQUEST_TIMEOUT = 20000;
    var REDIRECT_DELAY = 400;

    var TEXT = {
        sending: 'Отправка...',
        badPhone: 'Введите номер телефона полностью',
        failed: 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам.'
    };

    function endpointFor($form) {
        return $form.data('endpoint') || window.REPAIR_FORM_ENDPOINT || DEFAULT_ENDPOINT;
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
        errorBox($form).text(message).addClass('is-visible');
    }

    function clearError($form) {
        $form.find('.form-error').removeClass('is-visible').text('');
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
        window.location.href = $form.data('thanks') || DEFAULT_THANKS;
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

    $(function () {
        if ($.fn.mask) {
            $('[phoneMask_JS]').mask(PHONE_MASK);
        }
    });

    $(document).on('submit', 'form', function (e) {
        e.preventDefault();

        var $form = $(this);
        var $phone = $form.find('input[name="phone"]').first();
        var endpoint = endpointFor($form);
        var $btn = $form.find('.form-btn').first();

        clearError($form);

        if ($phone.length && digitCount($phone.val()) < PHONE_DIGITS) {
            markPhoneInvalid($phone);
            showError($form, TEXT.badPhone);
            return;
        }

        var formData = new FormData(this);
        formData.append('url', document.location.href);

        setBusy($btn, true);

        $.ajax({
            url: endpoint,
            data: formData,
            processData: false,
            contentType: false,
            type: 'POST',
            timeout: REQUEST_TIMEOUT
        }).done(function () {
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
            setBusy($btn, false);
            if ($phone.length) {
                markPhoneInvalid($phone);
            }
            showError($form, TEXT.failed);
            if (window.console && console.warn) {
                console.warn('[forms] POST ' + endpoint + ' failed: ' + (xhr.status || status) +
                    '. Задайте адрес обработчика в data-endpoint или window.REPAIR_FORM_ENDPOINT.');
            }
        });
    });

    $(document).on('input change', 'form input, form select, form textarea', function () {
        var $form = $(this).closest('form');
        $(this).removeClass('validate_error');
        clearError($form);
    });
}(jQuery));
